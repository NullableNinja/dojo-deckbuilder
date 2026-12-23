# Sign-in and cloud saves: Supabase setup

This turns on "Keep my progress everywhere" in **Field Agent menu, Your saves**: sign in with Google, Discord or an
e-mail link, and the save follows the player to every device. It is free (Supabase free plan, Google and Discord
sign-in at no cost) and takes about 45 minutes, once. **Nothing breaks before you do it:** without the two settings in
step 8 the sign-in never appears, the site makes no request to any service, and saves stay on the device exactly as
today.

Background and design: `docs/platform-plan.md` (section 2). Code: `app/platform/cloud-config.ts` (reads the settings),
`app/platform/cloud-supabase.ts` (the service, about 200 lines, no SDK), `app/platform/cloud-sync.ts` (the merge rules, unit-tested),
`app/platform/cloud-runtime.ts` (when to sync), `app/platform/cloud-account.tsx` (the panel).

## What is stored, and what protects it

| | |
|---|---|
| Stored in the cloud | One row per player: the sign-in id (a random UUID), the save (the same records as a save file, minus device-only ones and heavy replays), a revision number, and two timestamps. No e-mail address or Google / Discord profile (name, picture) is copied into our table. The save does carry what the player typed or picked in the game, like any save file: the agent name and avatar choice from Settings. |
| Your picture | Only if the player chooses one (Settings, You, Picture), in a record of its own (`paper-fu-picture-v1`) that the cloud save carries and that save files, `#save/` links, transfer codes and QR codes never do. An uploaded picture is kept as the 256px square the browser redrew (no location or camera details, at most about 45 KB). Gravatar keeps only the SHA-256 hash of the address, never the address; anyone who already knows the address could compute the same hash and match it. "Use my sign-in photo" keeps only that choice: the photo's address comes from the sign-in session and is fetched only after the player picks it. Choosing another picture deletes the upload or the hash. |
| Stored by Supabase Auth | The sign-in account itself (e-mail address and the provider's id). That is Supabase's `auth.users`, which our site never reads back except as "Signed in as" on the player's own device. |
| Community (migration 3, optional) | Ghosts of Ladder runs (nameplate, floor, fighter, deck, seed), the cards of opened packs (day and card only) and Department Rivalry K.O.s (season, side, count). Other signed-in players see these without any user id; rivalry rows only as totals. Written only through database functions that cap each player. See step 2c. |
| Public profile (migration 2, not used by the site yet) | The agent name, its four-digit number, avatar and board token, readable by signed-in players for friend search. Keyed by the sign-in id, which other players cannot read; no e-mail. See step 2b. |
| Stored on the device | The session tokens, in the storage adapter under a private record (`cloud-session-v1`). They are never put in a save file or the cloud, and signing out revokes the session and deletes them. |
| Sent before sign-in | Nothing. No analytics, no anonymous sessions, no request at all. |
| Who can read a save | Only its owner. Row-level security is on and forced; there is no policy for signed-out visitors, so the public key alone reads nothing. |
| What the database checks on every write | It is the owner's row (and not an anonymous sign-in); the save is a Paper-Fu save (format, version, only known fields, at most 200 records, record names in the site's pattern, every record and change time text, at most 200 change times); at most 1 MB; at most one write every 5 seconds; the revision moves forward by exactly one (two devices cannot silently overwrite each other); `created_at`, `updated_at` and the owner are set by the database, not the browser. |
| Delete | Players cannot delete rows directly. "Delete my account and cloud save" calls `delete_my_account()`, which takes no argument and deletes only the caller's row and sign-in account (the id comes from the caller's verified token). |
| Keys | The site uses only the project URL and the publishable (anon) key, which are public by design. The secret / `service_role` key is never used by the site and must never be put in the repository, the site, a chat or an issue. The site refuses to start sign-in if it is given a secret key by mistake. |
| Shared address | Every GitHub Pages project of the account lives on `nullableninja.github.io` and shares one browser storage, so any other Pages project published from the same account could read this site's records, sign-in tokens included. Publish only trusted projects there, or move the game to its own (custom) domain before many players sign in. |
| Browser policy | Every page carries a Content-Security-Policy: scripts only from the site, network connections only to the site and the one Supabase project host, and images from other sites only from six named hosts (Google's lh3 to lh6 photo hosts, Discord's avatar host and Gravatar), never a wildcard, and only once the player has chosen such a picture. No page address is sent to other sites (`no-referrer`). GitHub Pages cannot forbid framing, so the account panel offers no buttons when the page is shown inside another site. The offline package (file://) never offers sign-in. |
| Checked before sending | The site checks every save against the same rules before it uploads (`app/platform/cloud-save-rules.ts`), so it never sends one the database would refuse, and the Badge Office says in plain words which rule a save broke. A record whose name the database would refuse stays on the device instead of blocking the rest. `tests/platform/cloud-save-rules.test.mjs` reads this SQL and fails if the two ever differ. The database's checks stay the authority. |
| Tested | `tests/platform/supabase-policies.test.mjs` checks this SQL on every `npm test`, and with `PAPER_FU_TEST_POSTGRES` set it runs it against a scratch Postgres made to look like Supabase and tries to read, change and delete another player's save. |
| Sign-in flow | OAuth 2.0 with PKCE. A random verifier stays in the browser; a sign-in code returned to the site is useless without it, and the site only exchanges a code it asked for in the last 15 minutes. Return addresses are pinned in Supabase to the Pages site. |

## Steps

### 1. Create the project

1. Go to <https://supabase.com>, sign up (use a project e-mail, and turn on two-factor authentication for the
   account: **Account, Security**).
2. **New project**: name `paper-fu`, a strong database password (save it in your password manager; the site never
   needs it), the region nearest your players. Free plan.

### 2. Create the table and its protections

**SQL Editor, New query**, paste everything below, **Run**. It is safe to run again later.

```sql
-- Paper-Fu cloud saves (docs/supabase-setup.md). One row per signed-in player.
create table if not exists public.player_saves (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  save       jsonb not null,
  revision   bigint not null default 1 check (revision >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Shape and size, as a constraint as well as in the trigger below (defence in depth).
alter table public.player_saves drop constraint if exists player_saves_save_shape;
alter table public.player_saves add constraint player_saves_save_shape check (
  jsonb_typeof(save) = 'object'
  and save ->> 'format' = 'paper-fu-profile'
  and save -> 'version' = '1'::jsonb
  and jsonb_typeof(save -> 'keys') = 'object'
  and octet_length(save::text) <= 1000000
);

-- Deny by default. Supabase may grant new tables to the API roles automatically (or not, when that project option is
-- off): either way, take everything back first and give signed-in players exactly what the game needs. Signed-out
-- visitors (anon) get nothing. Players cannot delete rows directly (the site never does; delete + insert would also
-- skip the write limit and the revision check): the only way to remove a save is delete_my_account() below.
alter table public.player_saves enable row level security;
alter table public.player_saves force row level security;
revoke all on table public.player_saves from public, anon, authenticated;
grant select, insert on table public.player_saves to authenticated;
grant update (save, revision) on table public.player_saves to authenticated;

-- Each player reads and writes only their own row.
drop policy if exists "players read their own save" on public.player_saves;
drop policy if exists "players create their own save" on public.player_saves;
drop policy if exists "players update their own save" on public.player_saves;
drop policy if exists "players delete their own save" on public.player_saves;
create policy "players read their own save" on public.player_saves
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "players create their own save" on public.player_saves
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "players update their own save" on public.player_saves
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Every write is checked by the database: owner, shape, size, rate, revision. The error names are what the site reads.
-- Anonymous sign-ins (off by default, and the site never uses them) are refused too, so nobody can fill the database
-- with throwaway accounts that way.
create or replace function public.check_player_save() returns trigger
language plpgsql security invoker set search_path = '' as $$
declare
  me uuid := (select auth.uid());
begin
  if me is null or new.user_id is distinct from me
     or coalesce((select auth.jwt()) ->> 'is_anonymous', 'false') <> 'false' then
    raise exception 'paper_fu_save_not_yours' using errcode = '42501';
  end if;
  if octet_length(new.save::text) > 1000000 then
    raise exception 'paper_fu_save_too_large' using errcode = '22023';
  end if;
  if jsonb_typeof(new.save) <> 'object'
     or new.save ->> 'format' is distinct from 'paper-fu-profile'
     or new.save -> 'version' is distinct from '1'::jsonb
     or jsonb_typeof(new.save -> 'keys') is distinct from 'object'
     or (new.save ? 'savedAt' and jsonb_typeof(new.save -> 'savedAt') <> 'string')
     or (new.save ? 'stamps' and jsonb_typeof(new.save -> 'stamps') <> 'object')
     or exists (select 1 from jsonb_object_keys(new.save) as field where field not in ('format', 'version', 'savedAt', 'keys', 'stamps'))
     or (select count(*) from jsonb_object_keys(new.save -> 'keys')) > 200
     or exists (select 1 from jsonb_each(new.save -> 'keys') as rec where jsonb_typeof(rec.value) <> 'string' or rec.key !~ '^[a-z0-9][a-z0-9._-]{0,79}$')
     or (select count(*) from jsonb_object_keys(coalesce(new.save -> 'stamps', '{}'::jsonb))) > 200
     or exists (select 1 from jsonb_each(coalesce(new.save -> 'stamps', '{}'::jsonb)) as stamp where jsonb_typeof(stamp.value) <> 'string')
  then
    raise exception 'paper_fu_save_invalid' using errcode = '22023';
  end if;
  if tg_op = 'INSERT' then
    new.revision := 1;
    new.created_at := now();
  else
    if old.updated_at > now() - interval '5 seconds' then
      raise exception 'paper_fu_save_rate_limited' using errcode = 'P0001';
    end if;
    if new.revision is distinct from old.revision + 1 then
      raise exception 'paper_fu_save_conflict' using errcode = 'P0001';
    end if;
    new.user_id := old.user_id;
    new.created_at := old.created_at;
  end if;
  new.updated_at := now();
  return new;
end $$;
revoke all on function public.check_player_save() from public, anon, authenticated;

drop trigger if exists player_saves_check on public.player_saves;
create trigger player_saves_check before insert or update on public.player_saves
  for each row execute function public.check_player_save();

-- "Delete my account and cloud save": only ever the caller's own row and sign-in. It takes no argument, so there is no
-- way to name another player; the id comes from the caller's verified sign-in token. Deleting the sign-in also removes
-- the row (on delete cascade), even where row-level security hides it from the function's owner.
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
begin
  if me is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  delete from public.player_saves where user_id = me;
  delete from auth.users where id = me;
end $$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
```

Then **Database, Advisors, Security Advisor, Rerun**: it should list no warning for `player_saves` or
`check_player_save`. It may note that signed-in users can run the security-definer function `delete_my_account`:
that is intended (it is how a player deletes their own account, and it can only ever act on the caller).

### 2b. Migration 2: public agent profiles (for friends, later)

**Separate from step 2, and not needed yet:** the site does not read or write this table today. It is the schema the
friends features will use, ready so that names have a home that cannot clash. Run it once, any time after step 2
(**SQL Editor, New query**, paste, **Run**); it is safe to run again.

- **The key is the sign-in's user id** (`auth.users.id`, a random UUID), never the name. Names change; the id does not.
- **Public on purpose:** the display name, the four-digit number (unique together, in any letter case), avatar and
  board token. Any signed-in player can read these, to find a friend. Never the user id or the profile's times: the
  columns are granted one by one, so a request for `user_id` is refused (players change their own profile without
  naming it: row-level security finds their row).
- **Never here:** e-mail addresses or anything else from the sign-in account.
- **Only the owner** can create or change their profile. A name and number another player already holds is given a
  free number by the database. The word lists in `content/agent-names.json` are checked here too (whole words; the
  site's own check also folds look-alike letters, accents and digits). `tests/platform/agent-names.test.mjs` keeps the lists,
  the letters and the blocked numbers in this SQL equal to the site's.

```sql
-- Migration 2 (agent profiles): a public profile per signed-in player, so friends can find each other by handle
-- ("Laminated Tiger #4821"). Run it after step 2's SQL, in a new query. It is safe to run again.
-- The key is the sign-in's user id (a UUID from auth.users), never the name. No e-mail address is stored here, and
-- nothing from auth.users is ever exposed.
create table if not exists public.agent_profiles (
  user_id       uuid primary key references auth.users (id) on delete cascade,
  display_name  text not null,
  discriminator smallint not null,
  name_key      text generated always as (lower(display_name)) stored,
  avatar        text,
  board_token   text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- A handle is the name (in any letter case) plus the four-digit number, unique together.
alter table public.agent_profiles drop constraint if exists agent_profiles_handle_unique;
alter table public.agent_profiles add constraint agent_profiles_handle_unique unique (name_key, discriminator);

-- The site's screen-name rules (app/platform/screen-name.ts): 3 to 24 characters; Latin letters, digits, spaces and . - ' _;
-- starting and ending with a letter or digit, symbols never side by side (except "Dr. Ink"). Avatar and board token
-- are catalog ids.
alter table public.agent_profiles drop constraint if exists agent_profiles_shape;
alter table public.agent_profiles add constraint agent_profiles_shape check (
  char_length(display_name) between 3 and 24
  and display_name ~ '^[A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u024F\u1E00-\u1EFF0-9](?:[A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u024F\u1E00-\u1EFF0-9]|[ ''._-](?=[A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u024F\u1E00-\u1EFF0-9])|\. (?=[A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u024F\u1E00-\u1EFF0-9]))*$'
  and display_name ~ '[A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u024F\u1E00-\u1EFF]'
  and discriminator between 1 and 9999
  and (avatar is null or avatar ~ '^[a-z0-9-]{1,48}$')
  and (board_token is null or board_token ~ '^[a-z0-9-]{1,48}$')
);

-- Deny by default, then: signed-in players read every profile (name, number, avatar, token: friend search); each
-- player creates and changes only their own. Signed-out visitors get nothing. No one deletes a profile directly: it
-- goes with the account (delete_my_account(), on delete cascade).
alter table public.agent_profiles enable row level security;
alter table public.agent_profiles force row level security;
revoke all on table public.agent_profiles from public, anon, authenticated;
grant select (display_name, discriminator, name_key, avatar, board_token) on table public.agent_profiles to authenticated;
grant insert (user_id, display_name, discriminator, avatar, board_token) on table public.agent_profiles to authenticated;
grant update (display_name, discriminator, avatar, board_token) on table public.agent_profiles to authenticated;

drop policy if exists "signed-in players read profiles" on public.agent_profiles;
drop policy if exists "players create their own profile" on public.agent_profiles;
drop policy if exists "players update their own profile" on public.agent_profiles;
drop policy if exists "profile check reads handles" on public.agent_profiles;
create policy "signed-in players read profiles" on public.agent_profiles
  for select to authenticated using (coalesce((select auth.jwt()) ->> 'is_anonymous', 'false') = 'false');
create policy "players create their own profile" on public.agent_profiles
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "players update their own profile" on public.agent_profiles
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
-- The profile check (a trigger, security definer) reads every handle to find a free number; this names only the role
-- running this script, for owners without BYPASSRLS. No API role gains anything from it.
create policy "profile check reads handles" on public.agent_profiles
  for select to current_user using (true);

-- Every write is checked: owner (and not an anonymous sign-in), the word lists (the site's lists in
-- content/agent-names.json, matched whole word by whole word; the site also folds look-alikes, accents and digits),
-- at most one change every 5 seconds, times and owner set here. A handle another player holds gets a free number.
create or replace function public.check_agent_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  name_words text[] := regexp_split_to_array(lower(new.display_name), '[ ''._-]+');
  free integer;
begin
  if me is null or new.user_id is distinct from me
     or coalesce((select auth.jwt()) ->> 'is_anonymous', 'false') <> 'false' then
    raise exception 'paper_fu_profile_not_yours' using errcode = '42501';
  end if;
  if exists (select 1 from unnest(name_words) as word where
       word = any (array['ass', 'arse', 'asses', 'dick', 'dicks', 'cock', 'cocks', 'prick', 'sex', 'sexy',
         'nude', 'nudes', 'naked', 'horny', 'tit', 'tits', 'titty', 'boob', 'boobs', 'anal',
         'anus', 'cum', 'semen', 'rape', 'raped', 'spic', 'chink', 'kike', 'dyke', 'fag',
         'fags', 'heil', 'kys', 'kms', 'jihad', 'crap', 'hoe', 'hoes', 'thot', 'nut',
         'nuts', 'milf', 'dildos', 'coon', 'gook', 'wetback', 'beaner', 'negro', 'homo',
         'lesbo', 'incel', 'admin', 'admins', 'administrator', 'moderator', 'moderators',
         'mod', 'mods', 'staff', 'support', 'official', 'officials', 'system', 'sysadmin',
         'sysop', 'root', 'owner', 'developer', 'developers', 'dev', 'devs', 'gm',
         'helpdesk', 'anthropic', 'claude', 'null', 'undefined', 'bot'])
       or word ~ any (array['fuck', 'shit', 'cunt', 'nigger', 'nigga', 'faggot', 'bitch', 'whore', 'slut',
         'rapist', 'nazi', 'hitler', 'porn', 'penis', 'vagina', 'dildo', 'wank', 'twat',
         'bastard', 'asshole', 'jackass', 'cocksuck', 'retard', 'molest', 'pedophile',
         'paedophile', 'tranny', 'kkk', 'jizz', 'pussy', 'piss', 'suicide', 'terrorist',
         'dickhead', 'blowjob', 'handjob', 'orgasm', 'masturbat', 'ejaculat', 'erection',
         'genital', 'testicle', 'scrotum', 'boner'])
       or word ~ any (array['^admin', '^moderator', '^official', '^anthropic', 'admin$',
         'moderator$', 'official$', 'anthropic$']))
     or array_to_string(name_words, '') = any (array['paperfu', 'paperfuagent', 'fieldagent', 'dojoagent', 'agent', 'player', 'player1',
         'player2', 'guest', 'anonymous', 'unknown', 'deleted', 'deleteduser', 'everyone',
         'here', 'you', 'me', 'department', 'thedepartment', 'sensei', 'dojodeckbuilder'])
     or exists (select 1 from regexp_matches(new.display_name, '[0-9]+', 'g') as run
                where ltrim(run[1], '0') = any (array['69', '420', '1488', '8008', '6969', '80085', '58008']))
  then
    raise exception 'paper_fu_name_refused' using errcode = '22023';
  end if;
  if tg_op = 'INSERT' then
    new.created_at := now();
  else
    if old.updated_at > now() - interval '5 seconds' then
      raise exception 'paper_fu_profile_rate_limited' using errcode = 'P0001';
    end if;
    new.user_id := old.user_id;
    new.created_at := old.created_at;
  end if;
  if exists (select 1 from public.agent_profiles as taken where taken.name_key = lower(new.display_name)
             and taken.discriminator = new.discriminator and taken.user_id <> new.user_id) then
    select number into free from generate_series(1, 9999) as number
      where number <> all (array[69, 420, 1488, 8008, 6969])
        and not exists (select 1 from public.agent_profiles as taken where taken.name_key = lower(new.display_name)
                        and taken.discriminator = number and taken.user_id <> new.user_id)
      order by random() limit 1;
    if free is null then
      raise exception 'paper_fu_name_full' using errcode = '23505';
    end if;
    new.discriminator := free;
  end if;
  new.updated_at := now();
  return new;
end $$;
revoke all on function public.check_agent_profile() from public, anon, authenticated;

drop trigger if exists agent_profiles_check on public.agent_profiles;
create trigger agent_profiles_check before insert or update on public.agent_profiles
  for each row execute function public.check_agent_profile();
```

Then rerun the **Security Advisor**: no warning for `agent_profiles` or `check_agent_profile`. "Delete my account and
cloud save" removes the profile with the account (on delete cascade).

### 2c. Migration 3: community (ghosts, pack pulls, rivalry)

**Separate, additive, never required.** The game works the same with zero rows here and with sign-in off: Former
Employees staffs floors from your own lost runs and the seeded Temp Agency roster, Lost & Found and the Department
Rivalry run on seeded staff. Real players' rows are only mixed in once this has run and rows exist
(`app/platform/cloud-community.ts`). Run it once, **after step 2 and step 2b** (it reads the agent profile for the
ghost's nameplate), in a new query; it is safe to run again.

- **Nobody sees who.** Other players read a ghost's nameplate (the profile's display name, already word-list checked in
  step 2b), floor, fighter, deck and seed; a pull's day and card; and the rivalry's totals per side. Never a user id,
  an e-mail or a timestamp finer than what is listed. Column grants enforce it, so a request for `user_id` is refused.
- **Writes only through three functions** that take no player id (the id comes from the caller's verified token):
  `file_ladder_ghost`, `file_pack_pulls`, `file_rivalry_kos`. Players have no INSERT, UPDATE or DELETE on the tables.
- **Per-player caps, enforced here:** at most 50 ghosts each (oldest out), one every 30 seconds; at most 15 cards a
  call and 40 a day of pulls (a player's rows older than 30 days go when they next file); at most 10 K.O.s a day toward
  the rivalry, and one side a season. A day is a UTC day, whatever time zone a request asks for, and each player's
  calls run one at a time, so parallel requests cannot slip past a cap.
- **Rewards never depend on these rows.** Rivalry pay and the winning side's stamp come from the local rules; the cloud
  totals are display only, so a forged row can never pay anyone.
- **Anonymous sign-ins** read and write nothing; **signed-out visitors** (the public key) get nothing at all.
- Everything leaves with the account (`delete_my_account()`, on delete cascade).

```sql
-- Migration 3 (community): ghosts, pack pulls and the Department Rivalry. Run after step 2 and migration 2, in a new
-- query. It is safe to run again. Players read only non-identifying columns (never user_id), write only through the
-- three file_* functions below (no player id argument: the id comes from the verified token), and every cap is
-- enforced here. Nothing grants anything to anon.

-- The season: two weeks, numbered from Monday 2026-01-05 (UTC). app/platform/cloud-community.ts uses the same count.
create or replace function public.paper_fu_rivalry_season(on_day date) returns integer
language sql immutable set search_path = '' as $$ select ((on_day - date '2026-01-05') / 14)::integer $$;
revoke all on function public.paper_fu_rivalry_season(date) from public, anon, authenticated;

-- Ghosts: a fighter and final deck from a finished or lost Ladder run (engine/run/ghosts.mjs, the F4 shape). The
-- nameplate is copied from the player's agent profile (word-list checked in migration 2), never typed here.
create table if not exists public.ladder_ghosts (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  handle     text check (handle is null or char_length(handle) between 3 and 24),
  floor      smallint not null check (floor between 1 and 7),
  fighter    text not null check (fighter ~ '^[A-Z0-9][A-Z0-9-]{0,31}$'),
  deck       text[] not null check (array_ndims(deck) is null or (array_ndims(deck) = 1 and cardinality(deck) <= 40
                                     and array_to_string(deck, ',', '?') ~ '^[A-Z0-9][A-Z0-9-]{0,31}(,[A-Z0-9][A-Z0-9-]{0,31})*$')),
  run_seed   bigint not null check (run_seed between 0 and 9007199254740991),
  created_at timestamptz not null default now()
);
create index if not exists ladder_ghosts_by_floor on public.ladder_ghosts (floor, created_at desc);
create index if not exists ladder_ghosts_by_player on public.ladder_ghosts (user_id, created_at desc);

-- Pack pulls: one row per card a player pulled, the day only. Read through the pack_pulls view (counts per day and card).
create table if not exists public.pack_pull_cards (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references auth.users (id) on delete cascade,
  pulled_on  date not null default (now() at time zone 'utc')::date,
  catalog_id text not null check (catalog_id ~ '^[A-Z0-9][A-Z0-9-]{0,31}$')
);
create index if not exists pack_pull_cards_by_day on public.pack_pull_cards (pulled_on, catalog_id);
create index if not exists pack_pull_cards_by_player on public.pack_pull_cards (user_id, pulled_on);

-- Department Rivalry: one row per player and season. Other players only ever see the totals (rivalry_standings()).
create table if not exists public.rivalry_contributions (
  user_id    uuid not null references auth.users (id) on delete cascade,
  season     integer not null check (season >= 0),
  side       text not null check (side ~ '^[a-z0-9-]{1,32}$'),
  kos        integer not null default 0 check (kos >= 0),
  day        date not null default (now() at time zone 'utc')::date,
  kos_today  integer not null default 0 check (kos_today between 0 and 10),
  updated_at timestamptz not null default now(),
  primary key (user_id, season)
);

-- Days are UTC days, never the caller's time zone (the Data API lets a request choose its own time zone).
alter table public.pack_pull_cards alter column pulled_on set default (now() at time zone 'utc')::date;
alter table public.rivalry_contributions alter column day set default (now() at time zone 'utc')::date;
revoke all on sequence public.pack_pull_cards_id_seq from public, anon, authenticated;

-- Migration 2 tightening: other players read a profile's name, number, avatar and token, never its user id or times.
-- The profile check reads other rows to find a free number, so it runs as the owner (it is a trigger: nobody calls it).
revoke select on table public.agent_profiles from authenticated;
grant select (display_name, discriminator, name_key, avatar, board_token) on table public.agent_profiles to authenticated;
alter function public.check_agent_profile() security definer;

-- Deny by default on all three: row-level security on and forced, everything revoked, then only the columns below.
alter table public.ladder_ghosts enable row level security;
alter table public.ladder_ghosts force row level security;
alter table public.pack_pull_cards enable row level security;
alter table public.pack_pull_cards force row level security;
alter table public.rivalry_contributions enable row level security;
alter table public.rivalry_contributions force row level security;
revoke all on table public.ladder_ghosts from public, anon, authenticated;
revoke all on table public.pack_pull_cards from public, anon, authenticated;
revoke all on table public.rivalry_contributions from public, anon, authenticated;
grant select (id, handle, floor, fighter, deck, run_seed, created_at) on table public.ladder_ghosts to authenticated;
grant select (pulled_on, catalog_id) on table public.pack_pull_cards to authenticated;
grant select (season, side, kos, day, kos_today) on table public.rivalry_contributions to authenticated;

drop policy if exists "signed-in players read ghosts" on public.ladder_ghosts;
drop policy if exists "community functions keep ghosts" on public.ladder_ghosts;
drop policy if exists "signed-in players read pulls" on public.pack_pull_cards;
drop policy if exists "community functions keep pulls" on public.pack_pull_cards;
drop policy if exists "players read their own contribution" on public.rivalry_contributions;
drop policy if exists "community functions keep contributions" on public.rivalry_contributions;
drop policy if exists "community functions read nameplates" on public.agent_profiles;
create policy "signed-in players read ghosts" on public.ladder_ghosts
  for select to authenticated using (coalesce((select auth.jwt()) ->> 'is_anonymous', 'false') = 'false');
create policy "signed-in players read pulls" on public.pack_pull_cards
  for select to authenticated using (coalesce((select auth.jwt()) ->> 'is_anonymous', 'false') = 'false');
create policy "players read their own contribution" on public.rivalry_contributions
  for select to authenticated using ((select auth.uid()) = user_id);
-- The file_* functions below run as the role running this script (security definer). Row-level security is forced,
-- so that role needs its own policies where it does not bypass row-level security. They name only that role: no API
-- role (anon, authenticated) gains anything from them.
create policy "community functions keep ghosts" on public.ladder_ghosts
  for all to current_user using (true) with check (true);
create policy "community functions keep pulls" on public.pack_pull_cards
  for all to current_user using (true) with check (true);
create policy "community functions keep contributions" on public.rivalry_contributions
  for all to current_user using (true) with check (true);
create policy "community functions read nameplates" on public.agent_profiles
  for select to current_user using (true);

-- What real players pulled in the last seven days, counted per day and card. security_invoker: the view reads with the
-- caller's rights, so it shows exactly what the columns and policy above allow (never who).
create or replace view public.pack_pulls with (security_invoker = true) as
  select pulled_on, catalog_id, count(*)::integer as pulls
  from public.pack_pull_cards where pulled_on > (now() at time zone 'utc')::date - 7 group by pulled_on, catalog_id;
revoke all on table public.pack_pulls from public, anon, authenticated;
grant select on table public.pack_pulls to authenticated;

-- File a ghost from a finished or lost run. Oldest out past 50 per player; one every 30 seconds.
create or replace function public.file_ladder_ghost(ghost_floor integer, ghost_fighter text, ghost_deck text[], ghost_seed bigint) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  filed uuid;
begin
  if me is null or coalesce((select auth.jwt()) ->> 'is_anonymous', 'false') <> 'false' then
    raise exception 'paper_fu_community_not_signed_in' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('paper_fu_community:' || me::text, 0));
  if exists (select 1 from public.ladder_ghosts as mine where mine.user_id = me and mine.created_at > now() - interval '30 seconds') then
    raise exception 'paper_fu_ghost_rate_limited' using errcode = 'P0001';
  end if;
  insert into public.ladder_ghosts (user_id, handle, floor, fighter, deck, run_seed)
    values (me, (select profile.display_name from public.agent_profiles as profile where profile.user_id = me),
            ghost_floor, ghost_fighter, ghost_deck, ghost_seed)
    returning id into filed;
  delete from public.ladder_ghosts where id in (
    select mine.id from public.ladder_ghosts as mine where mine.user_id = me order by mine.created_at desc, mine.id offset 50);
  return filed;
end $$;

-- File the cards of one opened pack: at most 15 a call and 40 a day per player; a player's rows go after 30 days.
create or replace function public.file_pack_pulls(pulled text[]) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  utc_today date := (now() at time zone 'utc')::date;
  today integer;
begin
  if me is null or coalesce((select auth.jwt()) ->> 'is_anonymous', 'false') <> 'false' then
    raise exception 'paper_fu_community_not_signed_in' using errcode = '42501';
  end if;
  if pulled is null or array_ndims(pulled) is distinct from 1 or cardinality(pulled) > 15 then
    raise exception 'paper_fu_pulls_invalid' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('paper_fu_community:' || me::text, 0));
  select count(*) into today from public.pack_pull_cards as mine where mine.user_id = me and mine.pulled_on = utc_today;
  if today + cardinality(pulled) > 40 then
    raise exception 'paper_fu_pulls_daily_cap' using errcode = 'P0001';
  end if;
  insert into public.pack_pull_cards (user_id, pulled_on, catalog_id) select me, utc_today, card from unnest(pulled) as card;
  delete from public.pack_pull_cards as mine where mine.user_id = me and mine.pulled_on < utc_today - 30;
  return cardinality(pulled);
end $$;

-- Add K.O.s to this season's side: the side is locked for the season, at most 10 count a day (the rest are dropped,
-- not refused, so a long session never errors). Answers the caller's own row.
create or replace function public.file_rivalry_kos(chosen_side text, filed_kos integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  utc_today date := (now() at time zone 'utc')::date;
  this_season integer := public.paper_fu_rivalry_season(utc_today);
  mine public.rivalry_contributions;
  counted integer;
begin
  if me is null or coalesce((select auth.jwt()) ->> 'is_anonymous', 'false') <> 'false' then
    raise exception 'paper_fu_community_not_signed_in' using errcode = '42501';
  end if;
  if filed_kos is null or filed_kos < 1 or filed_kos > 1000 or chosen_side is null or chosen_side !~ '^[a-z0-9-]{1,32}$' then
    raise exception 'paper_fu_rivalry_invalid' using errcode = '22023';
  end if;
  insert into public.rivalry_contributions (user_id, season, side, day) values (me, this_season, chosen_side, utc_today)
    on conflict (user_id, season) do nothing;
  select * into mine from public.rivalry_contributions as entry where entry.user_id = me and entry.season = this_season for update;
  if mine.side <> chosen_side then
    raise exception 'paper_fu_rivalry_side_locked' using errcode = 'P0001';
  end if;
  if mine.day <> utc_today then
    mine.kos_today := 0;
  end if;
  counted := least(filed_kos, 10 - mine.kos_today);
  update public.rivalry_contributions as entry
    set kos = mine.kos + counted, kos_today = mine.kos_today + counted, day = utc_today, updated_at = now()
    where entry.user_id = me and entry.season = this_season;
  return jsonb_build_object('season', this_season, 'side', mine.side, 'kos', mine.kos + counted,
                            'kosToday', mine.kos_today + counted, 'counted', counted);
end $$;

-- This season's totals per side: players and K.O.s. Totals only, never a row or a player.
create or replace function public.rivalry_standings() returns table (season integer, side text, players integer, kos bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null or coalesce((select auth.jwt()) ->> 'is_anonymous', 'false') <> 'false' then
    raise exception 'paper_fu_community_not_signed_in' using errcode = '42501';
  end if;
  return query
    select entry.season, entry.side, count(*)::integer, sum(entry.kos)::bigint
    from public.rivalry_contributions as entry
    where entry.season = public.paper_fu_rivalry_season((now() at time zone 'utc')::date)
    group by entry.season, entry.side;
end $$;

revoke all on function public.file_ladder_ghost(integer, text, text[], bigint) from public, anon, authenticated;
revoke all on function public.file_pack_pulls(text[]) from public, anon, authenticated;
revoke all on function public.file_rivalry_kos(text, integer) from public, anon, authenticated;
revoke all on function public.rivalry_standings() from public, anon, authenticated;
grant execute on function public.file_ladder_ghost(integer, text, text[], bigint) to authenticated;
grant execute on function public.file_pack_pulls(text[]) to authenticated;
grant execute on function public.file_rivalry_kos(text, integer) to authenticated;
grant execute on function public.rivalry_standings() to authenticated;
```

Then rerun the **Security Advisor**. It may note that signed-in users can run the security-definer functions
`file_ladder_ghost`, `file_pack_pulls`, `file_rivalry_kos` and `rivalry_standings`: that is intended (they are the only
way to write, they act only for the caller, and they enforce the caps). There should be no warning for the three
tables or the `pack_pulls` view (it is `security_invoker`).

**Moderation, by hand (SQL Editor, as the owner).** A Report button in the game hides a ghost on that player's device
at once, for that visit; it sends nothing. To look at the newest ghosts, or remove one by its id:

```text
select id, handle, floor, fighter, created_at from public.ladder_ghosts order by created_at desc limit 50;
delete from public.ladder_ghosts where id = '00000000-0000-0000-0000-000000000000';
```

### 3. Lock down the API surface

1. **Project Settings, Data API**: *Exposed schemas* only `public`. Leave *Extra search path* as is.
2. **Database, Extensions**: if `pg_graphql` is on and you do not use GraphQL, turn it off (one less way in; row-level
   security would still apply).
3. **Project Settings, API Keys**: use the **publishable** key (`sb_publishable_...`), or the legacy **anon** key if
   that is all the page shows. Never copy the **secret** (`sb_secret_...`) or legacy **service_role** key anywhere.

### 4. E-mail sign-in links

1. **Authentication, Sign In / Providers, Email**: on. *Confirm email*: on. *Secure email change*: on.
2. **Authentication, Emails, Templates, Magic Link**: the default template is fine (it uses `{{ .ConfirmationURL }}`).
3. Before many players: the built-in mailer sends only a few e-mails an hour. Connect a free sender (for example
   Resend's free tier) under **Authentication, Emails, SMTP Settings** when you need more.

The link must be opened in the same browser that asked for it (that is where the PKCE verifier waits). The panel says
so.

### 5. Google

1. <https://console.cloud.google.com>: create a project `Paper-Fu`.
2. **APIs and Services, OAuth consent screen** (Google Auth Platform): *External*; app name `Paper-Fu`; your support
   e-mail; app domain and privacy-policy link when you have them; scopes: only `openid`, `email`, `profile` (the
   defaults). Publish the app when you are ready for everyone (until then only listed test users can sign in).
3. **Credentials, Create credentials, OAuth client ID, Web application**, name `Paper-Fu Supabase`.
   - *Authorised JavaScript origins*: `https://nullableninja.github.io`
   - *Authorised redirect URIs*: the **Callback URL** shown on Supabase's Google provider page
     (`https://<project-ref>.supabase.co/auth/v1/callback`).
4. Copy the **Client ID** and **Client secret** into **Supabase, Authentication, Sign In / Providers, Google**, save.
   The secret stays in Supabase, never in the repository.

### 6. Discord

1. <https://discord.com/developers/applications>, **New Application**, name `Paper-Fu`.
2. **OAuth2**: *Redirects*, **Add Redirect**: the **Callback URL** shown on Supabase's Discord provider page
   (`https://<project-ref>.supabase.co/auth/v1/callback`). Save.
3. Copy the **Client ID**, press **Reset Secret** and copy the **Client Secret** (shown once).
4. **Supabase, Authentication, Sign In / Providers, Discord**: on, paste both, save. Supabase asks Discord only for
   `identify` and `email`.

### 7. Pin the return addresses

**Authentication, URL Configuration**:

- *Site URL*: `https://nullableninja.github.io/dojo-deckbuilder/`
- *Redirect URLs*: exactly `https://nullableninja.github.io/dojo-deckbuilder/` (no wildcards). For testing a
  local build you may add `http://localhost:4173/dojo-deckbuilder/` and remove it again afterwards.
- Later, the Android app (Capacitor) adds its own address here, for example `com.nullableninja.dojo://auth-callback`,
  and the build sets `VITE_SUPABASE_REDIRECT_URL` to it.

Supabase refuses to return a sign-in to any address that is not on this list.

### 8. Give the site the two public values

**Project Settings, API Keys** (and **Data API** for the URL): copy the **Project URL** and the **publishable**
key. In GitHub: the repository, **Settings, Secrets and variables, Actions, Variables** tab (variables, not secrets:
these values are public and end up in the page), **New repository variable**:

| Name | Value |
|---|---|
| `VITE_SUPABASE_URL` | `https://<project-ref>.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | the publishable (or anon) key |
| `VITE_SUPABASE_REDIRECT_URL` | optional; leave it out for the website |

The deploy workflow passes them to the build. The next deploy shows "Keep my progress everywhere" in Your saves, and
the page's Content-Security-Policy allows exactly that project host.

### 9. Check it

1. Open the site, sign in with Google, play a match, open Your saves: "Last synced" shows a time.
2. Open the site in another browser, sign in with the same account: the career arrives (the page reloads once after
   the first sync).
3. **Table Editor, player_saves**: one row per account, holding only the id, the save, the revision and two times.
4. Without signing in, run this from any terminal. It must answer `permission denied for table player_saves` (or
   `[]`), never a row:
   `curl 'https://<project-ref>.supabase.co/rest/v1/player_saves?select=user_id' -H 'apikey: <publishable key>'`
5. Your saves, **Delete my account and cloud save**: the row and the account disappear from the dashboard.

### 10. Founder (optional, one statement)

The Founder's Frame and the Founder title are paid by an **entitlement on the account**, never by a name, an id or an
e-mail in the code. The site reads `paper_fu_entitlements` from the account's `app_metadata`, which only SQL or the
service role can write: a player cannot grant it to themselves (their own `user_metadata` is never read for it).

Find the account's **User UID** under **Authentication, Users** (click the account), put it in place of the zeros, and
run this once in the **SQL Editor**. It adds `founder` to whatever entitlements the account already has (running it
twice changes nothing) and shows the account it changed; if it shows no row, the UID did not match:

```sql
update auth.users set raw_app_meta_data = jsonb_set(coalesce(raw_app_meta_data, '{}'::jsonb), '{paper_fu_entitlements}', (select coalesce(jsonb_agg(distinct name), '[]'::jsonb) from jsonb_array_elements_text(coalesce(raw_app_meta_data -> 'paper_fu_entitlements', '[]'::jsonb) || '["founder"]'::jsonb) as granted(name))) where id = '00000000-0000-0000-0000-000000000000' returning id, email, raw_app_meta_data -> 'paper_fu_entitlements' as entitlements;
```

To take it back (one line, leaves any other entitlement in place):

```sql
update auth.users set raw_app_meta_data = jsonb_set(raw_app_meta_data, '{paper_fu_entitlements}', coalesce(raw_app_meta_data -> 'paper_fu_entitlements', '[]'::jsonb) - 'founder') where id = '00000000-0000-0000-0000-000000000000' returning id, raw_app_meta_data -> 'paper_fu_entitlements' as entitlements;
```

It shows the next time the site is opened while signed in (the site reads the account fresh once a visit), or right
after signing in. The first time a device sees the entitlement it **puts the frame and the title on by itself**: the ID
card wears the plate and the frame, the mat wears the frame (the phone mat too), and the Wardrobe lists both (nobody
else sees them listed). Taking either off in the Wardrobe sticks; the site does not put it back. It is cosmetic only:
no mode, reward or rule depends on it. The entitlement itself is kept in the private session record on the device,
never in a save file or the cloud save; the save only remembers which items are worn and that the gift was put on
once, which grants nothing (a save copied to another account wears the defaults there).

If nothing shows after a reload, the grant is most likely on another account (Google, Discord and an e-mail link make
separate accounts when their e-mails differ). Find the id this device uses: on the ID card's account page, **Your
data, Download** saves a file, and its `account.id` is the id. Put it in place of the zeros and check that one account
only:

```sql
select id, email, raw_app_meta_data -> 'providers' as providers, raw_app_meta_data -> 'paper_fu_entitlements' as entitlements from auth.users where id = '00000000-0000-0000-0000-000000000000';
```

No row: the id is from another project. No `["founder"]`: run the grant above with that id. Otherwise open the
browser's console: a note starting "Paper-Fu: kept the saved sign-in details" says why the account could not be read
fresh (an answer 401 or 403 means signing out and in again).

## Migration 5: function lockdown and folded names (applied 2026-12-18)

Applied directly to the live project through the Supabase connector on 2026-12-18; the SQL is
`supabase/migrations/20261218010000_lock_down_functions_and_fold_names.sql`. Nothing to paste by hand.

- No function in `public` is callable by `anon` or `PUBLIC`. `rls_auto_enable()` (the event-trigger function that turns
  row-level security on for new tables) is not callable through the API at all; the event trigger still fires.
- New functions in `public` start private (default privileges).
- A player-chosen discriminator can no longer be 69, 420, 1488, 8008 or 6969.
- Names are folded (accents, look-alike digits and symbols, separators) before the word-list check and before the
  "same name, same number" check, so `Adm1n`, `a.d.m.i.n` and `Ádmin` are refused and `Auntie.Parry` cannot sit on
  `AuntieParry`'s number. A unique index on the folded name and number (`agent_profiles_folded_handle_unique`,
  `supabase/migrations/20261218011500_unique_folded_handle.sql`) makes the database refuse a racing duplicate too.

The Security Advisor still lists five functions signed-in players can call as `SECURITY DEFINER`:
`delete_my_account`, `file_ladder_ghost`, `file_pack_pulls`, `file_rivalry_kos` and `rivalry_standings`. That is
intended: each one writes or reads a table players cannot touch directly, and each checks `auth.uid()`, refuses
anonymous sessions, validates its inputs (the table CHECKs cover floor, fighter, deck and card id shapes), rate-limits
under an advisory lock and pins `search_path = ''`. Turning them into `SECURITY INVOKER` would mean granting players
direct writes to those tables, which removes the rate limits.

Still a dashboard switch for the owner: **Authentication, Policies (or Providers > Email), Leaked password
protection: on.**

## Migration 7: crash reports (not applied yet)

`supabase/migrations/20261222010000_client_errors.sql` creates `public.client_errors` for the site's anonymous crash
reports (`docs/decisions/crash/crash-reports.md`) and `public.client_error_rate`, the per-player hourly count. Row-level
security is enabled and forced on both and every API grant is revoked. Only signed-in players (`authenticated`, a user
id, not an anonymous sign-in) may INSERT the listed columns of `client_errors`; `anon` gets nothing. Every field has a
size and shape CHECK. A trigger stamps the time and caps each player at 20 reports an hour and everyone at 500. A report
row carries no user id: only the count table does, and no client can read, change or delete either table. The site
sends a report only while the player is signed in to cloud save, with their session token. The owner reads reports in
the SQL editor. Until it runs, the site's reports are refused and nothing else changes.

## Migration 8: crash report retention (not applied yet)

`supabase/migrations/20261222020000_client_errors_retention.sql`, after Migration 7. A daily pg_cron job deletes reports
older than 30 days and hourly counts older than 1 day. Switch on the pg_cron extension (Database, Extensions) first.
Because row-level security is forced, the script gives the job's role a delete policy on both tables; without them the
job would silently delete nothing.

## Security checklist (dashboard)

- [ ] Two-factor authentication on the Supabase, GitHub, Google Cloud and Discord developer accounts.
- [ ] Row-level security **enabled and forced** on `player_saves`; Security Advisor shows no warnings (apart from the
      intended `delete_my_account` note).
- [ ] `anon` has no privileges on `player_saves` (step 2 revokes them); `delete_my_account` not executable by `anon`;
      `authenticated` has no DELETE on `player_saves`.
- [ ] **Authentication, Sign In / Providers**: *Allow anonymous sign-ins* **off** (the default; the database refuses
      their saves anyway). *Allow new users to sign up* on.
- [ ] If migration 2 has run: row-level security **enabled and forced** on `agent_profiles`; `anon` has no privileges
      on it; `authenticated` has no DELETE on it.
- [ ] If migration 3 has run: row-level security **enabled and forced** on `ladder_ghosts`, `pack_pull_cards` and
      `rivalry_contributions`; `anon` has no privileges on them, on `pack_pulls` or on the `file_*` functions;
      `authenticated` has no INSERT, UPDATE or DELETE on the three tables and cannot select `user_id` from any of them.
- [ ] Exposed schemas: only `public`; `pg_graphql` off if unused.
- [ ] Email provider: *Confirm email* on, *Secure email change* on.
- [ ] Redirect URLs: only the Pages address (plus localhost while testing, removed afterwards). No wildcards.
- [ ] **Authentication, Rate Limits**: keep the defaults or lower them (e-mails sent per hour, sign-ups and sign-ins
      per 5 minutes per IP, token refreshes, OTP verifications). The database adds its own limit: one save write per
      player every 5 seconds.
- [ ] **Authentication, Attack Protection**: leave CAPTCHA off for now (the site does not send a CAPTCHA answer yet,
      so turning it on would stop every e-mail sign-in). If sign-up spam ever shows up, have CAPTCHA support (free
      Turnstile or hCaptcha) added to the site first, then turn it on. Each account can hold at most 1 MB, so the free plan's 500 MB fits hundreds of real players but could be
      filled by a few hundred fake accounts; **Reports, Database** shows the size.
- [ ] **Authentication, Sessions**: refresh-token rotation on (default) with reuse detection; access tokens expire
      after one hour (default 3600 seconds).
- [ ] Google OAuth client: only the Supabase callback as redirect URI; consent screen scopes only openid, email,
      profile.
- [ ] Discord application: only the Supabase callback as redirect; the bot is not needed and stays off.
- [ ] No other Pages project of the `nullableninja` account that you do not fully trust (they share this site's
      browser storage, sign-in tokens included). A custom domain for the game removes this; moving domains needs a
      save-file hand-over, because browser storage does not follow a domain change.
- [ ] Only the publishable / anon key is in GitHub variables. The secret / service_role key is nowhere outside the
      Supabase dashboard.
- [ ] A free project pauses after about a week with no activity; any visit to the dashboard wakes it. Saves stay on
      each device meanwhile, and sync resumes.

## Key rotation

Do this on a schedule (for example twice a year) and immediately if a key might have leaked.

- **Publishable key**: **Project Settings, API Keys**, create a new publishable key; update `VITE_SUPABASE_ANON_KEY`
  in GitHub; redeploy (re-run the workflow); once the new deploy is live, delete the old key. Players stay signed in.
- **Secret key** (never used by the site): if one ever leaks, revoke it at once on the same page and create a new one.
- **Legacy JWT keys** (older projects): **Project Settings, JWT Keys**, move to the new signing keys and the
  publishable key, then follow the publishable-key steps. Rotating the legacy JWT secret signs everyone out.
- **Google / Discord client secrets**: create a new secret in the Google Cloud console (Credentials, the client, Add
  secret) or Discord (OAuth2, Reset Secret), paste it into the Supabase provider, then delete the old one.
- **Database password**: **Project Settings, Database, Reset database password** (the site never uses it).

## Limits worth knowing

- Merging keeps the larger of every counter and the union of cards, so spending a Booster Ticket on one phone while
  another phone is offline can give the ticket back after the next sync. Nothing earned is ever lost.
- Settings and mode progress use "the copy changed most recently wins", per record. Two devices playing the same mode
  at the same time keep the later one's run; the career (Merit, cards, wins) keeps both.
- Replays and postcards stay in the save file and on the device; they are not uploaded, which keeps the cloud copy
  small (the cap is 1 MB).
- Matches in progress, the mat layout and sign-in tokens never leave the device.
