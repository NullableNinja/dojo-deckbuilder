# Crash reports

**Status:** built; the table waits on Migration 7 (`supabase/migrations/20261222010000_client_errors.sql`), which the
lead applies. Until then a report is refused by the service and the refusal is counted as a soft failure, nothing more.

## Why

When the game errors on the owner's phone there is no console to read. A small, anonymous report of each unhandled
error, sent to the project's own Supabase, lets the error be found and fixed without asking anyone for a screenshot.

## Who sends (lead decision, 2026-12-22)

Only a player signed in to cloud save sends reports: they have already opted into the cloud. The stated principle
"Nothing leaves this device until you sign in" stays true word for word. Signed out, a crash still shows the memo, and
nothing is sent, counted or kept (no install id is made, the reporter is not even downloaded). The signed-in account
panel says so: "Signed in, the game also sends anonymous crash reports (no email or account details) so we can fix
errors." The report still goes with the public key, never the player's token, so a row is not tied to an account.
"Signed in" is the same check the cloud runtime uses: a kept session record on this device.

## What is captured

Only the listener (`app/platform/crash-capture.ts`) and the crash memo are in the shell; the reporter
(`app/platform/crash-reporter.ts`, with the payload builder) downloads on the first crash, so a visit that never crashes
never pays for it. If that download fails too (offline, a stale build), the memo still shows and the lost report is
counted as a soft failure (`crash-report-load`).

- `window` `error` events that carry an `ErrorEvent` (runtime errors; failed image or script loads are not crashes).
- `unhandledrejection` events.
- Render faults that escape every page guard: a top-level `CrashBoundary` (`app/shell/crash-boundary.tsx`) wraps the
  app, reports the fault and shows a paper memo with a Reload button in place of a blank page. The memo is in the shell,
  not a lazy chunk, because after a crash a download may be what failed. It uses the shared tokens (`--pf-canvas`,
  `.paper-stack`, `.eyebrow`, `.button.primary`), so it reads in both themes; the Reload button is 44px tall and nothing
  in it moves. The memo is `role="alert"` and focus moves to Reload when it appears: the page that held focus is gone,
  and Reload is the one way on.
- Errors thrown while the entry's own imports evaluate run before the listeners exist and are not captured. Page-level
  faults that `PageGuard` handles stay where they are (the page notice) and are not reported in this first version.

## What is sent (and what never is)

One JSON row, built in `app/platform/crash-payload.ts`:

| Field | Shape |
| --- | --- |
| `source` | `error`, `rejection` or `render` |
| `message` | `Name: message`, scrubbed, at most 500 characters |
| `stack` | scrubbed, at most 2048 bytes of UTF-8 |
| `route` | the route name only (`#ladder`, `#card`, `#save`): what follows can be a card, a friend code or a whole save |
| `build` | the build stamp (`VITE_APP_BUILD`, the commit) |
| `browser` | family and platform only, such as `chrome-android` (no version, no device model) |
| `viewport` | a width bucket and orientation, such as `w414-portrait` |
| `theme` | `light`, `dark` or `unknown` |
| `install_id` | a random UUID made on this device for this purpose (`paper-fu:crash-install-id-v1`, internal: never exported or synced) |

Scrubbing replaces every address with its file name and position (`index-ab12.js:1:99`; origin, query and fragment go),
and every e-mail, token, UUID (so an account id), long key-like string and run of seven or more digits with a
placeholder. No account id, e-mail, sign-in token, save or exact screen size is ever read into the report. Objects
thrown that are not errors are described by type only, never serialised.

## Throttling

At most 5 reports per tab session, and each distinct crash (FNV-1a of message and stack) once, from any source. The
count and the fingerprints live in session storage (`paper-fu:crash-reports-sent-v1`), so a crash that reloads the tab
in a loop still stops at five. If storage is blocked the cap is kept in memory for the page. The database adds its own
cap: one install id files at most 20 reports an hour.

## Sending

The same small fetch contract as the cloud save (`app/platform/cloud-supabase.ts`): one POST to
`/rest/v1/client_errors` with the public (anon) key, `Prefer: return=minimal` (so the table needs no read grant),
`credentials: "omit"`, `keepalive`. Only production website builds with cloud settings send, and only for a signed-in player;
development, the offline package, builds without Supabase and signed-out players send nothing. The service_role key is never used or needed. The site's
Content-Security-Policy already allows the project host.

## Never throws

Every step is inside a `try`; a failure is named with `softFailure` (`crash-report`, `crash-report-send`,
`crash-report-install-id`, `crash-report-sent-record`) and the game carries on. Tests feed it a failing send, a failing
context, a failing id source, blocked storage and odd thrown values.

## The table

Row-level security enabled and forced; everything revoked from `public`, `anon` and `authenticated`; then an explicit
`grant insert (source, message, stack, route, build, browser, viewport, theme, install_id)` to `anon, authenticated`
(automatic grants are off on this project). The insert policy and the column CHECKs bound every size and shape; a
`before insert` trigger (security definer, `search_path = ''`, not callable) stamps `id` and `created_at` and applies the
hourly cap. No client has a SELECT, UPDATE or DELETE grant or policy. The owner reads reports in the SQL editor.

Verified on a scratch Postgres 16 with non-superuser roles: inserts as `anon` and `authenticated` land; reading,
updating and deleting are refused; a client-chosen `created_at`, an oversized stack and a route with a query are
refused; the 21st report in an hour from one install is refused; the script runs twice cleanly.

## Not done here

- Applying the migrations (the lead does).

## Retention

Migration 8 (`supabase/migrations/20261222020000_client_errors_retention.sql`, separate, not applied) schedules a daily
pg_cron job, `paper-fu-client-errors-retention` at 04:23 UTC, that deletes reports older than 30 days. It needs the
pg_cron extension switched on first (Database, Extensions). Running it again replaces the job. The delete statement was
checked on the scratch Postgres; the schedule itself was not (no pg_cron there).
