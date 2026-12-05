# Collaborative Worlds setup

Use the existing Free project. Keep existing Studio drafts and token templates in their browser-local store. Only the separate collaborative board uses PostgreSQL. Its public read stream contains coordinates, palette indexes, and revisions. Guest IDs and history stay in a private schema.

1. In **SQL Editor → New query**, paste and run [the migration](migrations/202612050001_collaborative_worlds.sql) once. It adds only the pixel table to the Realtime publication. In **Database → Publications → supabase_realtime**, confirm that `public.collab_pixels` is listed.
2. In a disposable test project only, run [the rollback-only verification query](verify-collaborative-worlds.sql) in SQL Editor. A successful run rolls back all fixtures. To prepare a read-only demo, register the verified Wrapped SOL mint or substitute another mint you have independently verified.

   ```sql
   insert into public.collab_worlds (mint)
   values ('So11111111111111111111111111111111111111112')
   on conflict (mint) do nothing;
   ```
3. In Cloudflare **Turnstile → Add widget**, register the intended demo hostname. In Supabase **Settings → Authentication → Bot and Abuse Protection**, enable CAPTCHA, select **Turnstile**, and save the widget secret there. Set only the public site key locally as `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, then restart or rebuild. The existing public Supabase URL and publishable key are sufficient. Keep the Turnstile secret, DB password, and privileged Supabase keys out of the app.
4. In **Authentication → Providers**, enable anonymous sign-ins in the disposable test project after CAPTCHA is configured. Review **Authentication → Rate Limits**. Use only isolated credentials and test boards for write-path QA. Keep all boards in the shared project read-only.

## Phase 3.1 read-only checkpoint

- The shared project reported zero write-enabled boards. Wrapped SOL returned revision 0 with writes disabled. The public client could read the snapshot, and placement history was unavailable through the public API.
- Two independent Realtime subscriptions joined successfully. Desktop and 320 px touch browser sessions displayed the read-only board. The mobile session recovered its read-only state after an offline/online cycle while desktop stayed connected.
- Browser checks recorded no signup or placement requests and found no CoinGecko key in inspected responses or browser requests. The local environment file is ignored by Git.

### Mandatory gates before public writes

All gates are **BLOCKED** until a disposable Supabase stack with PostgreSQL, Auth, Realtime, server-side CAPTCHA, and separate test credentials is available. A subscription or a read-only reconnect does not verify delivery after a write.

| Gate | Required evidence |
| --- | --- |
| Authorization | Unauthenticated and unauthorized callers cannot place pixels. Direct client mutations fail for both public and authenticated roles. |
| CAPTCHA | Auth rejects missing, invalid and replayed tokens where applicable, and accepts a fresh valid challenge. |
| Atomic placement | Concurrent requests preserve board revision consistency, history and request idempotency. |
| Cooldown | The database enforces the five-second default across concurrent requests and boards for the same guest. |
| Realtime delivery | A committed placement reaches a second independent session and agrees with the authoritative snapshot. |
| Recovery | Reconnection after writes, duplicates and revision gaps converge to the snapshot. |
| Cleanup and regression | Remove isolated fixtures and rerun the full regression suite. |

Keep the shared board flags disabled until all gates pass and release approval is given.

The app does not create boards or apply migrations. Keep initial testing to a few boards. Monitor Realtime fan-out, auth signups, and database growth under **Organization → Usage**. Set a placement-history retention policy before opening the demo broadly. Each placement adds a history row, and the cooldown is per guest session identity across boards.
