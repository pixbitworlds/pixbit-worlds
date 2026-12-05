-- Run in SQL Editor after the migration. All fixtures are rolled back.
begin;
insert into public.collab_worlds (mint) values ('11111111111111111111111111111111111111111111');
do $$
begin
  if pg_catalog.has_function_privilege('anon', 'public.collab_place(text,integer,integer,integer,uuid)', 'EXECUTE')
    or pg_catalog.has_table_privilege('anon', 'public.collab_pixels', 'INSERT,UPDATE,DELETE')
    or pg_catalog.has_table_privilege('authenticated', 'public.collab_pixels', 'INSERT,UPDATE,DELETE')
    or pg_catalog.has_table_privilege('authenticated', 'public.collab_worlds', 'UPDATE')
    or pg_catalog.has_table_privilege('authenticated', 'collab_private.placements', 'SELECT') then
    raise exception 'Unexpected API privileges';
  end if;
end;
$$;
set local role authenticated;
select pg_catalog.set_config('request.jwt.claims',
  '{"sub":"57f4b870-60ef-41e1-a53f-75d5ab9eb077","role":"authenticated","is_anonymous":true}', true);
do $$
declare m constant text := '11111111111111111111111111111111111111111111';
begin
  if public.collab_place(m, 0, 0, 0, '3518cd59-d767-43a9-a0cc-099bb3f04110')->>'status' is distinct from 'closed' then
    raise exception 'Closed board accepted placement';
  end if;
end;
$$;
reset role;
update public.collab_worlds set writes_enabled = true where mint = '11111111111111111111111111111111111111111111';
set local role authenticated;
do $$
declare
  m constant text := '11111111111111111111111111111111111111111111';
  request constant uuid := '3518cd59-d767-43a9-a0cc-099bb3f04110';
begin
  begin
    perform public.collab_place(m, 32, 0, 0, request);
    raise exception 'Out-of-range placement accepted';
  exception when invalid_parameter_value then null;
  end;
  if public.collab_place(m, 0, 0, 0, request)->>'status' is distinct from 'placed' then
    raise exception 'Guest placement did not succeed';
  end if;
  if public.collab_place(m, 0, 0, 0, request)->>'revision' is distinct from '1' then
    raise exception 'Duplicate was not idempotent';
  end if;
  if public.collab_place(m, 1, 0, 1, '3518cd59-d767-43a9-a0cc-099bb3f04111')->>'status' is distinct from 'cooldown' then
    raise exception 'Cooldown was not enforced';
  end if;
  if public.collab_snapshot(m)->>'revision' is distinct from '1' then
    raise exception 'Snapshot revision is wrong';
  end if;
end;
$$;
reset role;
do $$
begin
  if (select count(*) from collab_private.placements where mint = '11111111111111111111111111111111111111111111') <> 1 then
    raise exception 'Placement history is wrong';
  end if;
end;
$$;
rollback;
