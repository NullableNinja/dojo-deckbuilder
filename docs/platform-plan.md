# Platform plan: saves that stay, sign-in, an installable app, Android, and mode unlocks

Owner request (Tommy, Dec 2026): stop losing data when the browser closes, add a sign-in that works on GitHub Pages,
keep data on phones, find out whether the game can become an Android `.apk`, and unlock modes as the player levels
up. Also: judge an outside UX review. Story Mode and the Card Forge belong to other teams and are left out here.

---

## The short version (read this first)

**Why your data disappeared.** Three things, in order of how likely they are to have hit you:

1. **A site update on Dec 3 moved every save to a new name, and nothing carried the old saves over.** The commit
   "Use the preserved V2 sprites with the current game" (`3957c16e`) renamed every storage record, the career
   included, from `paper-fu-career-v1` to `dojo-deckbuilder-v2:paper-fu-career-v1` (and the same for Case Files,
   Kata, Daily Bout, Personnel, cosmetics, the theme...). There was no migration, so the first visit after that
   deploy started a brand-new career. **Your old progress is very probably still sitting in your browser under the
   old names.** I reproduced this headlessly: a career with 4,321 Merit under the old name is ignored and the site
   shows a fresh career at 0. The first fix below offers to bring it back.
2. **"Leave the mat" throws away the match you are in.** It deletes the saved match immediately, with no question.
   The outside review flagged this too.
3. **The browser itself.** Closing a normal window does *not* wipe the save (I closed and reopened a real browser
   profile: everything survived). But these do: a private/incognito window; a "clear cookies and site data when
   you close" setting (Brave, Firefox strict mode, Edge "clear on close", some antivirus "privacy cleaners"); Safari
   deleting site storage after 7 days without a visit (unless the site is added to the Home Screen); low disk
   space (the site has never asked the browser to protect its storage; I measured `persisted: false`); and every
   different address being a separate save (the live site, `localhost:4917`, `localhost:4918` and each preview link
   are four different save slots).

**What I recommend building, in this order:**

1. **Save rescue (small, now):** bring back pre-Dec-3 saves, make "Leave the mat" keep the match, ask the browser to
   protect our storage and show whether it did ("Protected on this device"), and a test that fails if any save
   record is ever renamed again without a migration. (Dec 12: the rescue and the protection request have since been
   removed; see section 2.1.)
2. **One storage adapter** that every save goes through, with a list of every record, a second copy in the
   browser's database that restores itself if the main copy comes back empty, and the save file and transfer code you
   already have. (Dec 12: the second copy has since been removed; see section 2.1.)
3. **Sign in to keep your progress everywhere (Supabase, free):** Google or an e-mail link. Your save is uploaded only
   after you sign in. With no Supabase settings at build time, the sign-in button simply does not appear.
4. **Installable app:** "Add to Home Screen" with a proper icon from the origami star, a status bar that matches
   light or dark, and a service worker that lets the game open offline but never keeps an old version forever.
5. **Mode unlocks:** Quick Duel and Story Mode open from the start; the rest open by Clearance Level. Locked modes
   stay visible with "Unlocks at Clearance Level N". Anything you have already played stays open for you.
6. **The UX review fixes we agree with** (list at the end).

**Can it become an Android app?** Yes. Vite and Node only *build* the game; what ships is plain HTML, CSS and
JavaScript, which Android can run. Two honest routes, both described below. The cheapest first step costs nothing:
once step 4 ships, Chrome on Android installs the site as a real home-screen app. The Google Play Store costs a
one-time US$25 developer fee, and a new personal developer account must run a closed test (currently 12 testers for
14 days) before the app can be published to everyone.

**What only you can do** is in "Owner steps" near the end: about 30-45 minutes to create the free Supabase project and
the Google sign-in, and paste two public values into the GitHub repository settings.

---

## 1. Investigation: why saves were lost

### Every place the site stores things (Dec 11, `origin/main` 6ba318c9)

All durable records live in `localStorage` under the prefix `paper-fu:` (before the Dec 12 repository move:
`dojo-deckbuilder-v2:`, copied over once at start, see `docs/archive/repo-move.md`) (constant `PREFIX` in
`app/platform/profile-bundle.ts`). About 45 records, written by about 40 modules, each with its own `getItem`/`setItem`.

| Kind | Records (after the prefix) | Modules |
|---|---|---|
| Career (Merit, cards, foils, stamps, wallet, stats) | `paper-fu-career-v1` and `-backup` (checksummed, restores from the backup if damaged, never overwrites a newer schema) | `app/career/career.ts` |
| Progress by mode | `paper-fu-field-test-v1` (Corporate Ladder), `paper-fu-cases-v1`, `paper-fu-kata-v1`, `paper-fu-daily-v1`, `paper-fu-job-board-v1`, `paper-fu-quarterly-review-v1`, `paper-fu-fundamentals-v1`, `paper-fu-story-mode-v1`, `paper-fu-personnel-v1`, `paper-fu-living-dojo-v1`, `paper-fu-postcards-v1`, `paper-fu-replays-v1`, `finished-bouts-v1`, `paper-fu-banter-v1`, `paper-fu-orientation-v1` | one store module each |
| Collection extras | `paper-fu-cosmetics-v1`, `paper-fu-card-picks-v1`, `paper-fu-card-layout-v1`, `dojo-binder-v1`, `paper-fu-forge-v3` (+ legacy `-v1`), Forge ledger | `cosmetics.ts`, `card-style.ts`, `playtest.tsx`, `forge-binder*.ts` |
| Matches in progress | `ddb-engine-duel`, `ddb-field-match` | `quick-duel-table.tsx`, `playtest.tsx` |
| Settings | `paper-fu-theme`, `paper-fu-user-profile-v1`, `paper-fu-sound-v1`, `paper-fu-edition-v1`, `ddb-experiments`, `paper-fu-mat-layout`, `ddb-saved-teams`, `ddb-vfx-mode`, `paper-fu-field-test-watch`, friends | `user-preferences.ts`, `paper-foley.ts`, `editions.ts`, ... |
| Pictures | IndexedDB `paper-fu-forge` (Forge uploads) | `forge-pictures.ts` |
| Backups | Removed Dec 12 (IndexedDB `paper-fu-backups`: daily, before-load and before-sync bundles). The cloud save, save file and transfer code are the backups | — |
| Per-visit only (sessionStorage, by design) | launch hand-off, open page tabs, library tab, quick-start ticks, Fundamentals "seen" note, stale-build reload guards | `launch-queue.ts`, `page-tabs.tsx`, ... |

What is already good: the career is checksummed with a backup copy; a damaged career is restored rather than
overwritten; save files and transfer codes are size-checked and staged (nothing is half-written); daily IndexedDB
backups exist; storage that is blocked is detected (`status: "unavailable"`) instead of crashing.

### Causes found

| # | Cause | Evidence | Severity |
|---|---|---|---|
| 1 | **Dec 3 key rename without migration.** Every record moved from a bare name to the `dojo-deckbuilder-v2:` prefix (the prefix until the Dec 12 repository move). | `git show 3957c16e` (career, cases, cosmetics, daily, experiments, postcards, kata, launch, orientation, sound, personnel, engine duel, binder, theme). No code reads the old names. Headless repro: old-name career with 4,321 Merit ignored; the page shows a new career. The outside review saw both `paper-fu-theme` and `paper-fu:paper-fu-theme` on the live site: the old records are still there. | Lost everything once, for every player |
| 2 | **"Leave the mat" deletes the match in progress.** | `app/mat/match-table.tsx`: `onExit={() => { clearSaved(); onExit(); }}`, called from the desk's "Leave the mat" with no confirmation. | Loses the current match |
| 3 | **Storage never marked persistent.** | No `navigator.storage.persist()` anywhere; measured `persisted: false`. Under disk pressure Chrome and Firefox may evict "best-effort" sites without asking. | Rare, total loss |
| 4 | **Browser privacy settings and private windows.** | A fresh non-persistent context gets a new career id every time (reproduced). "Clear on exit" settings behave the same. | Total loss each time; only a file or the cloud survives it |
| 5 | **Safari's 7-day rule.** Safari deletes script-written storage (localStorage and IndexedDB) for a site not visited in 7 days of Safari use, unless it was added to the Home Screen. | WebKit tracking-prevention policy. | Total loss on iPhone/iPad/Mac Safari |
| 6 | **Different addresses are different saves.** Local previews on different ports, PR previews and the live site never share storage. | Same-origin rule. | Looks like loss when switching links |
| 7 | **Shared origin.** Every GitHub Pages project of the account lives on `nullableninja.github.io`, so every project there shares one storage. The prefix stops name clashes, but any of those sites can read or clear our records. | Same-origin rule; the Dec 3 commit says it was made to "scope browser data to V2". | Risk, not observed |
| 8 | **The IndexedDB backups do not restore themselves.** They are only offered in Settings, and they sit in the same storage the browser clears, so they do not survive causes 4 and 5. | `profile-bundle.ts`, `profile-save.tsx`. | Limits recovery |

Not causes: the service worker only deletes its own page caches (`sw.js` activate), never save data; the stale-build
reload uses sessionStorage guards only; no code calls `localStorage.clear()`; the career never overwrites a record it
cannot read. For the Forge team (not changed here): the Forge's draft desk is kept in sessionStorage, so an unsaved
draft is lost when the tab closes.

Honest limit: a site can only *ask* the browser to keep its storage. The only protections that survive "clear on
exit", private windows and Safari's 7-day rule are a copy somewhere else: a save file, or the cloud after sign-in.

---

## 2. Design: one storage adapter, a mirror, and cloud sync

### 2.1 The adapter (`app/platform/save-store.ts`, new)

One small module every save goes through. It replaces direct `localStorage` calls one module at a time (each store
keeps its own pure reducer; only the read/write lines change).

- **Manifest** (`app/platform/save-manifest.ts`): one entry per record with its name, owner module, sync policy and merge rule:
  - `career`: merged with the existing `economy.mergeCareers` (largest of each counter, union of cards, foils and
    stamps; nothing is ever removed).
  - `progress`: per-record merge that keeps the larger counter and the union of cleared items (Kata solved, Case Files
    closed, Personnel seals, Daily streak best...). Each store exports its own pure `merge(a, b)`.
  - `newest`: settings (theme, sound, name, avatar, accent): the newer write wins.
  - `device`: never synced (mat layout, the match in progress, stale-build guards, launch queue).
  A unit test scans `app/` and `src/` for storage names and fails if one is missing from the manifest, and a second
  test fails if a manifest entry is renamed without a `renamedFrom` migration. This prevents a repeat of Dec 3.
- **Versioned envelope**: the adapter records a `save-format` number and runs ordered migrations on start
  (`renamedFrom`, shape upgrades) before any page reads. Migrations copy; they never delete the source until the
  copy has been read back.
- **Change stamps**: each write also records the time per record (`save-stamps`), used for the "newest" rule and
  for sync.
- **Persistence**: on the first real progress (first match finished), call `navigator.storage.persist()`. Settings
  (behind the Field Agent menu) shows one line: "Protected on this device" or "Your browser may clear this save if
  space runs low. Install the app or sign in to keep it safe." Never a blocking prompt.
  **Removed (Dec 12):** the protection request (`app/save-protection.ts`, the `persist()` calls after the first pack
  and on a save-file download) and the "On this device" card in Settings are gone, with the copy about how safe the
  save is in this browser.
- **Mirror**: after each write (debounced to once every few seconds and on `pagehide`), the adapter writes the same
  bundle to IndexedDB (`paper-fu-save-mirror`). On start, if the career is
  missing in localStorage but the mirror has one, it restores the mirror automatically and shows a toast "Your save
  was restored from this device's backup". This covers localStorage-only clears, a failed write when storage is
  full, and damaged records. (It cannot survive a full "delete site data".)
  **Removed (Dec 12):** the mirror (`app/save-mirror.ts`, IndexedDB `paper-fu-save-mirror`), its automatic restore at
  start and the "Your save was restored" toast are gone. Startup (`app/platform/save-startup.ts`) now runs the migrations, the
  outside-writes check and the profile settle only, and deletes the orphaned `paper-fu-save-mirror` and
  `paper-fu-backups` databases. The automatic backups (`paper-fu-backups`) were removed the same day.
- **Files and codes** keep working exactly as today (`profile-bundle.ts`): Save file, transfer code and QR. Add an
  "Export now" reminder in Settings after every 5 Clearance Levels if the player is not signed in.
- **Pre-Dec-3 rescue**: a one-time migration looks for the old bare names. If it finds a career there it does *not*
  merge silently (the old names might also belong to another project on the shared origin). It shows a card on
  Home: "We found an older save on this browser: Clearance Level 7, 23 wins, last played Dec 2. Bring it back?"
  Yes merges it with the career merge (nothing is lost either way) and copies the other old records that do not
  exist yet under the new names. No leaves it alone and stops asking.
  **Removed (Dec 12):** the one-time rescue (`app/save-rescue.ts`, its Settings card, its toast and the
  `save-rescue-v1` / `save-rescue-toast` records) is gone; it was only ever needed once.

### 2.2 Cloud sync (`app/platform/cloud-sync.ts` pure logic, `app/platform/cloud-supabase.ts` the service)

- **Inert by default.** `cloud-supabase.ts` is only imported if `import.meta.env.VITE_SUPABASE_URL` and
  `VITE_SUPABASE_ANON_KEY` are both present at build time. Without them: no sign-in button, no network calls, no
  extra download. The Supabase client is loaded lazily, only when the player opens Account or already has a session.
- **Nothing leaves the device unless the player signs in.** No analytics, no anonymous sessions. One exception: an
  anonymous, scrubbed crash report when the game errors (`docs/decisions/crash/crash-reports.md`).
- **Sign-in** lives in the Field Agent menu: "Keep my progress everywhere" opens a sheet with "Continue with Google"
  and "E-mail me a sign-in link". Uses Supabase Auth with the **PKCE flow** (the sign-in returns `?code=` in the
  query string, which does not collide with our `#hash` routes).
- **One row per player** (`player_saves`): the save bundle (the same shape as the save file), the per-record change
  stamps, the save-format version, and timestamps.
- **Sync rules** (pure functions, unit-tested with the service mocked):
  - *First sign-in on a device*: download the account's save, merge with the local save record by record (career
    merge, progress merge, newest for settings), write locally, upload the result. Nothing is ever removed.
  - *Later*: upload after each finished match, on level-up and on `pagehide` (debounced); download on start and when
    the tab becomes visible again.
  - *Conflicts*: the upload says "I last saw version `updated_at = X`". If the row changed since (another device),
    download, merge, retry. So two phones playing at once both keep their wins.
  - *Offline*: play continues; the next successful sync merges.
  - *Device-only records* (a match in progress, mat layout) never upload.
- **Account page** (Field Agent menu): signed-in e-mail, last synced time, "Sync now", "Download my data" (the save
  file), "Sign out", "Delete my account and cloud save" (deletes the row; the device keeps its local save).
- **Later on the same project**: usernames, friends, postcard duels, weekly scores (`docs/accounts-plan.md`).

### 2.3 Database (paste into Supabase, SQL Editor, once)

> **Superseded by `docs/supabase-setup.md`** (built Dec 11 with the owner's security update: Google, e-mail link and
> Discord; only the user id, the save and timestamps stored; database-side checks on owner, shape, size, write rate
> and revision; `delete_my_account()`; a Content-Security-Policy). The sketch below is kept for the record.

```sql
-- One cloud save per signed-in player.
create table public.player_saves (
  user_id      uuid primary key references auth.users (id) on delete cascade,
  bundle       jsonb not null,                    -- the same bundle as the save file: { format, version, savedAt, keys }
  stamps       jsonb not null default '{}'::jsonb,-- record name -> last change time (ISO string)
  save_format  integer not null default 1,
  device       text,                              -- last device label, for "last synced from"
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint bundle_is_a_save check (bundle ->> 'format' = 'paper-fu-profile'),
  constraint bundle_size check (pg_column_size(bundle) < 8000000)
);

-- Row-level security: each player reads and writes only their own row. No policy for the anon role, so signed-out
-- visitors can read nothing.
alter table public.player_saves enable row level security;

create policy "players read their own save" on public.player_saves
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "players create their own save" on public.player_saves
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "players update their own save" on public.player_saves
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "players delete their own save" on public.player_saves
  for delete to authenticated using ((select auth.uid()) = user_id);

-- updated_at is set by the database, so the client cannot fake it (used for conflict checks).
create or replace function public.touch_updated_at() returns trigger
  language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;
create trigger player_saves_touch before update on public.player_saves
  for each row execute function public.touch_updated_at();
```

The project URL and the anon (or "publishable") key are public by design: row-level security is what protects the
data. The **service_role / secret key is never put in the repository, the site, or a chat.**

---

## 3. Installable app (PWA)

Today: `public/manifest.webmanifest` has only the SVG favicon marked "any maskable" (Android crops it badly), one fixed
`theme_color`, and the service worker does not keep the game's JavaScript, so opening it offline shows a broken page.

Plan:
- **Icons** from the origami shuriken in `public/favicon.svg`: PNG 192 and 512 ("any"), a 512 "maskable" with the
  mark inside the safe zone on ink blue, a 180 `apple-touch-icon`, generated by a script (`scripts/build/make-icons.mjs`,
  headless Chromium render) and committed.
- **Manifest**: `display: "standalone"`, `start_url: "./#home"`, `id`, `scope`, no `orientation` lock (dropped Dec 22, app feel #8: the sideways layouts reach the installed app),
  light `background_color` paper, `theme_color` ink; plus two `<meta name="theme-color">` tags with
  `media="(prefers-color-scheme: light|dark)"`, still overridden by the existing inline script when the player picks
  a theme in Settings. Apple: `apple-mobile-web-app-capable`, status-bar style per theme.
- **App-shell service worker**: the build writes the list of its own files and its build id into `sw.js`
  (a small Vite plugin). Install precaches `index.html` and the current build's JS/CSS; each build gets its own cache
  and `activate` deletes every older one. Navigation is network-first (with a short timeout) and falls back to the
  cached shell offline. The existing `build.json` check and `controllerchange` reload stay. Result: the game opens
  with no connection, and a new deploy replaces the old one on the next online visit. It can never pin an old build:
  the worker itself is fetched with `updateViaCache: "none"` and the page always asks the network first.
- **Install prompt**: a quiet "Install the app" row in the Field Agent menu (Chrome's `beforeinstallprompt`; on iOS a
  short "Share, then Add to Home Screen" note). Installing also makes Chrome far more likely to grant persistent
  storage, and exempts iOS from the 7-day rule.
- Checked in both themes at 390x844, 360x780, 430x932, plus tablet and desktop.

---

## 4. Android: the honest path

Vite and Node are only the workshop; the finished game in `dist/` is a static website, and Android can run it.

| | Installed web app (PWA) | Trusted Web Activity (TWA) | Capacitor |
|---|---|---|---|
| What it is | Chrome installs the site as a home-screen app | A thin Play Store app that opens the live site full-screen in Chrome | A real app with the game files bundled inside, running in Android's WebView |
| Cost | $0 | $25 one-time Play fee | $25 one-time Play fee |
| Updates | Instant (deploy to Pages) | Instant (it is the website) | A new store release, or a "live update" service |
| Offline | After the app-shell worker (section 3) | Same as the PWA | Always (files are inside the app) |
| Storage | Browser storage, protected once installed | Shared with Chrome's storage for the site | App-private, kept until uninstall; can add native storage (Capacitor Preferences or SQLite) behind our adapter |
| Sign-in | Same as the website | Same as the website | Needs a deep-link return address added in Supabase and Google; Google sign-in can use the native account picker later |
| Catch | Not in the Play Store | Must prove ownership with a file at `https://nullableninja.github.io/.well-known/assetlinks.json`, which only the account's root Pages repo (`NullableNinja.github.io`) or a custom domain can serve | More moving parts: Android Studio, signing keys, store screenshots |

Google Play facts to check on the day: the one-time registration fee is US$25; new *personal* developer accounts must
run a closed test with at least 12 testers for 14 days before production access; Play needs a privacy policy URL and
a Data safety form (we declare: e-mail and game progress, only when signed in). An `.apk` can also be built and
installed on your own phone with no Play account at all ("install unknown apps").

**Recommendation:** ship the PWA first (it is free and already behaves like an app on Android), then Capacitor when
you want the Play Store, because it gives offline play and storage the browser cannot clear. **What we build now so
that is easy later**: the storage adapter (one place to swap in native storage), the existing `--mode offline` build
(relative `./` paths, which Capacitor needs), no hard-coded `https://nullableninja.github.io` links inside the game,
safe-area padding (already on), and sign-in through one module whose return address is configurable.

---

## 5. Mode unlocks

> **Superseded (Dec 11):** the owner set a different unlock table, a longer curve, quarter milestones and Foil Sheets.
> What was built is in `docs/progression.md`; the levels are `unlock-mode` rewards in `content/packs.json` and the
> modes are `content/modes.json` (not `content/mode-unlocks.json`), and grandfathering is `modesUsed` on the career
> (not a separate record). The proposal below is kept for its reasoning.

### Rules
- Quick Duel and Story Mode are open from the very first visit. The Fundamentals (the tutorial) are open too, since
  they teach the game.
- **Reference never locks**: Full Rules, Glossary, Rulings, Backstory, Search, Settings, Save, and any direct link to
  one card's page (`#cards/<id>`), so rules and search links always work. The Card Library *browser* unlocks by level.
- Every other mode opens at a Clearance Level (the existing Merit track in `content/packs.json`; a win pays 100
  Merit, a loss 40, the first win of the day +50).
- Open Dojo and the `unlockEverything` switch open every mode. Testers can use Open Dojo.
- **Grandfathering**: on the first load after this ships, every mode the player has any history in is recorded as
  open for good (in a new record `paper-fu-mode-access-v1`, synced with the save). Evidence: matches in
  `career.stats.byMode` and receipts, or the mode's own progress record existing (Ladder, Case Files, Kata, Daily,
  Job Board, Quarterly Review, Postcards, Replays, Personnel, Fundamentals, opened packs for Collection).
  Nothing a player has used ever locks.

### Proposed levels (data table `content/mode-unlocks.json`; the career schema and engine are untouched)

| Mode | Level | Why there | Roughly when |
|---|---|---|---|
| Quick Duel | 1 | The core game | Start |
| Story Mode | 1 | The guided path | Start |
| The Fundamentals | 1 | Tutorial | Start |
| Card Library (browse) | 2 | After the first match, cards mean something | 1-2 matches |
| Collection and packs | 2 | The level-1 Booster Ticket waits here | 1-2 matches |
| Daily Bout | 2 | A reason to come back tomorrow, once the basics are known | 1-2 matches |
| Boss Blitz | 3 | Level 3 already unlocks the first Boss (Director Clipwell) | ~3 wins |
| Friend duels (postcards, pass-and-play) | 3 | Share once you can play | ~3 wins |
| Replays | 3 | Something to replay by then | ~3 wins |
| Corporate Ladder | 4 | A longer run once a few fighters are unlocked | ~5 wins |
| Job Board | 4 | Daily contracts after the Ladder intro | ~5 wins |
| Card Forge | 5 | Arrives with the First Printing and the second Forge slot | ~7 wins |
| Personnel Files | 5 | Mastery makes sense after several fighters | ~7 wins |
| Case Files | 6 | Level 6 brings the second Boss | ~9 wins |
| Kata Problems | 6 | Puzzles for players who know the cards | ~9 wins |
| Quarterly Review | 8 | Weekly watched battle for regulars | ~14 wins |

### Where it shows
- **Home and Play**: locked modes stay visible, greyed paper with a brass "Sealed" stamp and "Unlocks at Clearance
  Level N", plus how far away it is ("about 2 wins"). Tapping opens a short sheet, not a dead end.
- **Direct links** (`#fieldtest`, `#forge`...) to a locked mode show a friendly gate page: the mode's name and one
  line about it, "Sealed until Clearance Level N, you are Level X", a progress bar, and two buttons: Quick Duel and
  Story Mode. Never a blank page or a silent redirect.
- **Level track** (Collection): each level row lists the modes it opens beside its other rewards (read from the
  table; `packs.json` rewards are not changed).
- **Level-up celebration**: a "New file cleared" line with the mode name and an "Open it" button; no confetti when
  reduced motion is on.
- **Navigation** keeps working with keyboard and screen readers: locked items say "locked, unlocks at Clearance
  Level N" in their accessible name.

Module plan: `app/play/mode-unlocks.ts` (pure: `modeAccess(career, history, table)` returns open/locked with the level and
the reason), `app/play/mode-gate.tsx` (the gate page and sheet), small changes to `companion-app.tsx` routing,
`mobile-dojo-home.tsx`, the Play mode chooser, the level track and the level-up toast. Story Mode files are not
touched; the gate wraps routes from the outside.

---

## 6. The outside UX review: verdicts

| # | Point | Verdict | Reason / what we do |
|---|---|---|---|
| 1 | Footer shows inside the live mat; mat taller than the window on desktop | **Accept** | The live-mat rules hide the thumb bar and back-to-top but not `.site-footer`. Hide it and fit the mat to `100dvh`. |
| 2 | "Leave the mat" exits instantly | **Accept, top priority** | It also deletes the match (cause 2 above). A confirm sheet: "Leave and keep this match" (default) / "Forfeit". The kept match shows as "Resume" on Home and Play. |
| 3 | Corporate Ladder starts on an accidental fighter tap | **Accept** | Tap selects; a pinned "Clock in as <fighter>" button starts. |
| 4 | Card of the Day stuck on "Pulling the file..." | **Adapt** | Verify first on a slow network; render the last known card immediately from a cache and swap, or a designed paper skeleton. |
| 5 | First vs Second Printing confusing | **Adapt** | One short explainer in the Card Library and Collection and a printing badge on each card. The Forge wording belongs to the Forge team. Which printing is "playable" must match the current truth (every card is playable since decision 140), so the copy is checked against the engine first. |
| 6 | Story and Jobs in the bottom nav; "Run" means Ladder | **Adapt** | The bottom nav stays four items for thumb reach. Rename "Run" to "Ladder" (or the mode's name) and put Story and Jobs on the Today strip on Home. Story Mode's own screens belong to its team. |
| 7 | Two theme keys disagree | **Accept (cause found)** | The bare `paper-fu-theme` is the pre-Dec-3 record. The rescue migration reads it once, then removes it. Default stays the system theme. |
| 8, 9 | Story map, comics | **Other team** | Story Mode team. |
| 10 | Double-tap card model invisible; "Take the hit" | **Adapt** | The mat's tap model is a Phase 1 interaction decision; add a first-turn hint strip and show the damage on the button ("Take the hit, 3 damage"). No rules change. |
| 11 | Fight log covers FIGHT after Take the job | **Accept** | Open collapsed, never over the primary action, focus in/out and Escape. |
| 12 | 30-level track all expanded; pack opening has no reveal | **Accept / Adapt** | Show the current and next two levels with "Show all 30". Pack opening was rebuilt recently; verify the tap-to-flip step on phone and fix if it is skipped. |
| 13 | Today grid orphan; Index lists Story twice; three PLAY buttons | **Accept** | Even grid at each width; one Story entry; one primary Play per screen. |
| 14 | "Filed under Play the Game" on every route | **Accept** | Use the mode's own name. |
| 15 | Glossary tips for Merit, stubs, testimony, Clearance; one card explaining Merit, Tickets, Packs | **Accept** | Glossary links on those words and one "How rewards work" card in Collection. |
| 16 | Damage preview first | **Accept** | Show the total first, the arithmetic behind "Why?". |
| 17 | Manifest, theme-color per theme, standalone, app-shell worker | **Accept** | Section 3. |
| 18 | Light stage reads as a dark void; contrast of brass/muted small text; toast over nameplate; ember focus ring on cream | **Adapt** | The dark stage in light mode was a deliberate stage choice; verify contrast with measurements, fix the text and focus-ring contrast that fail, move the toast. |
| A11y | HP tier by colour only; nav icons not hidden; reduced motion gaps; YELL/ASCEND/INITIATE need descriptions | **Accept** | Numeric HP and a text tier, `aria-hidden` icons, a reduced-motion sweep, `aria-describedby` on phase controls. |
| Other | Job contract not restated at "Take the job"; Ladder reward rules in small print; foils hard to find | **Accept** | Restate the terms on the confirm step; a plain rewards line on the Ladder; foil filter in Collection. |
| Other | Forge "Save to my binder" placement | **Other team** | Forge team. |

---

## 7. Build order (each step: tests, build, both themes, three phone sizes, then a commit)

Status (Dec 11): steps 1-4 and 6 are built: the pre-Dec-3 rescue and the protection request, the storage adapter and
mirror, cloud sync, the installable app (modules `app/save-*.ts`, `app/cloud-*.ts`, `app/shell/install-app.ts`,
`scripts/lib/app-shell.mjs`), and the UX review fixes: "Leave the mat" asks first and keeps the match, which Home offers to
resume (`app/mat/saved-match.ts`; on main the auto-battle Leave sheet in `app/mat/auto-battle-ui.tsx` asks: hand it to Auto,
keep it for later, or abandon it); the desktop mat fits the window without the footer; the Ladder's
"Clock in as ..."; Card of the Day cached with a skeleton; one printing explainer, printing badges and "Playable in
matches"; one theme record with a "Match this device" default (`app/platform/theme-choice.ts`); "Take the hit · N damage"; the
fight log as a focus-managed dialog; the level track at three levels with "Show all"; HP tiers in words; Story Mode and
the Job Board in Home's Today. Step 5 (mode unlocks) waits for the owner's revised levels.

Dec 12: the pre-Dec-3 rescue, the protection request and the IndexedDB mirror from steps 1 and 2 have been removed
(section 2.1). The storage adapter, the manifest tests, cloud sync, the daily backups and the installable app stay.

1. **Save rescue**: pre-Dec-3 rescue card; "Leave the mat" keeps the match with a confirm sheet; `persist()` and
   the protection line in Settings; the storage-name manifest test.
2. **Storage adapter and mirror**: `save-store.ts`, manifest, change stamps, IndexedDB mirror with automatic
   restore; move the stores over one at a time.
3. **Cloud sync**: pure merge/sync module with tests, Supabase module (lazy, inert without settings), Account sheet
   in the Field Agent menu, deploy workflow reads the two public values from repository variables.
4. **Installable app**: icons, manifest, theme-color, app-shell worker, install row.
5. **Mode unlocks**: table, pure access module with grandfathering, gates, Home/Play, level track, level-up.
6. **UX review fixes** accepted above, smallest first.
7. **Android**: only once you decide; the earlier steps keep the door open.

---

## Owner steps (Tommy)

About 30-45 minutes, once, when you want sign-in turned on. Nothing breaks before you do this.

1. Go to supabase.com, sign up (free plan; use a project e-mail, not a personal one), **New project**, name it
   `paper-fu`, pick the region nearest your players, save the database password in your password manager.
2. In the project: **SQL Editor**, paste the SQL from section 2.3, **Run**.
3. **Authentication, Sign In / Providers**: turn on **Email** (magic link). For Google: in console.cloud.google.com
   create a project, **APIs and Services, OAuth consent screen** (External, app name "Paper-Fu", your support
   e-mail), then **Credentials, Create credentials, OAuth client ID, Web application**, and add the "Callback URL"
   Supabase shows on its Google provider page as an authorised redirect URI. Paste the Google client ID and secret
   into Supabase's Google provider (they stay in Supabase, never in the repository).
4. **Authentication, URL Configuration**: Site URL `https://nullableninja.github.io/dojo-deckbuilder/`; Redirect
   URLs: the same, plus `http://localhost:5173/dojo-deckbuilder/` and `http://localhost:4173/dojo-deckbuilder/`
   for testing.
5. **Project Settings, API**: copy the **Project URL** and the **anon / publishable** key (never the service_role or
   secret key).
6. In GitHub: the repository, **Settings, Secrets and variables, Actions, Variables**, add `VITE_SUPABASE_URL` and
   `VITE_SUPABASE_ANON_KEY` with those two values. The next deploy shows "Keep my progress everywhere" in the Field
   Agent menu.
7. Optional, before many players: the free plan's built-in e-mail sends only a few sign-in e-mails an hour; connect a
   free e-mail sender (for example Resend's free tier) under **Authentication, SMTP** when needed. Free projects
   pause after about a week with no activity; any visit to the dashboard wakes them.
8. To find your lost progress right now, before any of this ships: on the computer and browser you used before
   Dec 3, open the live site, press F12, **Application, Local storage**, and look for `paper-fu-career-v1` without
   the `paper-fu:` prefix (or the older `dojo-deckbuilder-v2:`). If it is there, do not clear site data: step 1 of the build will offer to bring
   it back. (Dec 12: the in-game rescue has been removed; recover such a save by hand from the
   Application tab, or skip this step.)

## Questions for the owner

1. Approve the unlock levels in section 5 (especially Card Library at 2, Forge at 5, Quarterly Review at 8)? Should
   Open Dojo open every mode?
2. Sign-in methods: Google and e-mail link to start (Apple only matters for an iPhone app)? OK to use a generated
   agent name ("Agent Stapler-482") rather than free-text usernames, which avoids moderation and under-13 issues?
3. Android: PWA first and Capacitor later for the Play Store (recommended), or a TWA (which needs the root
   `NullableNinja.github.io` repository or a custom domain)? Would you consider a custom domain? It would also give
   the game its own storage instead of sharing `nullableninja.github.io` with your other projects.
4. The pre-Dec-3 rescue: offer it on Home (recommended) or only in Settings?
5. Which browser and device were you using when progress vanished, and does that browser clear data on close? That
   tells us whether the rescue alone fixes your case.
