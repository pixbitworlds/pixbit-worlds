begin;

create schema if not exists collab_private;
revoke all on schema collab_private from public, anon, authenticated;

create table public.collab_worlds (
  mint text primary key check (mint ~ '^[1-9A-HJ-NP-Za-km-z]{32,44}$'),
  revision bigint not null default 0 check (revision between 0 and 9007199254740991),
  cooldown_seconds integer not null default 5 check (cooldown_seconds between 1 and 300),
  writes_enabled boolean not null default false
);

create table public.collab_pixels (
  mint text not null references public.collab_worlds(mint),
  x smallint not null check (x between 0 and 31),
  y smallint not null check (y between 0 and 31),
  color smallint not null check (color between 0 and 11),
  revision bigint not null check (revision between 1 and 9007199254740991),
  primary key (mint, x, y)
);

create table collab_private.guest_limits (
  guest uuid primary key,
  last_placed_at timestamptz
);

create table collab_private.placements (
  mint text not null references public.collab_worlds(mint),
  revision bigint not null,
  x smallint not null check (x between 0 and 31),
  y smallint not null check (y between 0 and 31),
  previous_color smallint check (previous_color between 0 and 11),
  color smallint not null check (color between 0 and 11),
  guest uuid not null,
  request_id uuid not null,
  placed_at timestamptz not null,
  primary key (mint, revision),
  unique (guest, request_id)
);

alter table public.collab_worlds enable row level security;
alter table public.collab_pixels enable row level security;
alter table collab_private.guest_limits enable row level security;
alter table collab_private.placements enable row level security;

revoke all on public.collab_worlds, public.collab_pixels,
  collab_private.guest_limits, collab_private.placements from public, anon, authenticated;
grant select on public.collab_worlds, public.collab_pixels to anon, authenticated;
create policy read_registered_worlds on public.collab_worlds for select to anon, authenticated using (true);
create policy read_registered_pixels on public.collab_pixels for select to anon, authenticated using (true);

create function public.collab_snapshot(p_mint text)
returns jsonb language sql stable security invoker set search_path = ''
as $$
  select pg_catalog.jsonb_build_object(
    'revision', w.revision,
    'writesEnabled', w.writes_enabled,
    'pixels', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'x', p.x, 'y', p.y, 'color', p.color, 'revision', p.revision))
      from public.collab_pixels p where p.mint = w.mint
    ), '[]'::jsonb))
  from public.collab_worlds w where w.mint = p_mint;
$$;

create function public.collab_place(p_mint text, p_x integer, p_y integer, p_color integer, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_guest uuid := auth.uid();
  v_last timestamptz;
  v_now timestamptz;
  v_retry timestamptz;
  v_world public.collab_worlds%rowtype;
  v_previous smallint;
  v_revision bigint;
begin
  if v_guest is null or (auth.jwt()->>'is_anonymous') is distinct from 'true' then
    raise exception 'Guest session required' using errcode = '42501';
  end if;
  if p_mint is null or p_mint !~ '^[1-9A-HJ-NP-Za-km-z]{32,44}$'
    or p_x is null or p_x not between 0 and 31 or p_y is null or p_y not between 0 and 31
    or p_color is null or p_color not between 0 and 11 or p_request_id is null then
    raise exception 'Invalid placement' using errcode = '22023';
  end if;

  -- Serialize across worlds per guest, then serialize board revisions.
  -- Check the gate before creating private records for disabled boards.
  if not exists (select 1 from public.collab_worlds where mint = p_mint and writes_enabled) then
    return pg_catalog.jsonb_build_object('status', 'closed');
  end if;
  insert into collab_private.guest_limits (guest) values (v_guest) on conflict do nothing;
  select last_placed_at into v_last from collab_private.guest_limits where guest = v_guest for update;
  select * into v_world from public.collab_worlds where mint = p_mint for update;
  if not found or not v_world.writes_enabled then
    return pg_catalog.jsonb_build_object('status', 'closed');
  end if;
  select revision into v_revision from collab_private.placements
    where guest = v_guest and request_id = p_request_id and mint = p_mint
      and x = p_x and y = p_y and color = p_color;
  if found then
    return pg_catalog.jsonb_build_object('status', 'placed', 'revision', v_revision);
  end if;
  if exists (select 1 from collab_private.placements where guest = v_guest and request_id = p_request_id) then
    raise exception 'Placement request already used' using errcode = '22023';
  end if;

  v_now := pg_catalog.clock_timestamp();
  v_retry := v_last + pg_catalog.make_interval(secs => v_world.cooldown_seconds);
  if v_now < v_retry then
    return pg_catalog.jsonb_build_object('status', 'cooldown',
      'waitMs', ceil(extract(epoch from (v_retry - v_now)) * 1000)::integer);
  end if;

  select color into v_previous from public.collab_pixels where mint = p_mint and x = p_x and y = p_y;
  v_revision := v_world.revision + 1;
  insert into public.collab_pixels (mint, x, y, color, revision)
    values (p_mint, p_x, p_y, p_color, v_revision)
    on conflict (mint, x, y) do update set color = excluded.color, revision = excluded.revision;
  update public.collab_worlds set revision = v_revision where mint = p_mint;
  insert into collab_private.placements (mint, revision, x, y, previous_color, color, guest, request_id, placed_at)
    values (p_mint, v_revision, p_x, p_y, v_previous, p_color, v_guest, p_request_id, v_now);
  update collab_private.guest_limits set last_placed_at = v_now where guest = v_guest;
  return pg_catalog.jsonb_build_object('status', 'placed', 'revision', v_revision,
    'waitMs', v_world.cooldown_seconds * 1000);
end;
$$;

revoke execute on function public.collab_snapshot(text) from public, anon, authenticated;
grant execute on function public.collab_snapshot(text) to anon, authenticated;
revoke execute on function public.collab_place(text, integer, integer, integer, uuid) from public, anon, authenticated;
grant execute on function public.collab_place(text, integer, integer, integer, uuid) to authenticated;

-- Despite the authenticated grant, all boards start closed and must be opened explicitly.
alter publication supabase_realtime add table public.collab_pixels;

commit;
