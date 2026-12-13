-- Migration 4 (hardening). Paper-Fu cloud: docs/supabase-setup.md, step 2d. Run it after step 2 and migrations 2 and 3,
-- in a new query, as the project owner. It is safe to run again. The owner runs it by hand; the site works before and
-- after it (ghosts read before it runs simply come back empty).
--
--   1. One fold for names: lower case, accents removed, the dotless i, digits read as letters (as the site reads them,
--      app/platform/screen-name.ts) and separators stripped. It keys a handle's uniqueness (name_key) and the word
--      lists are matched against it, so look-alike spellings neither dodge the lists nor impersonate a handle.
--   2. The four-digit number never takes one of the blocked numbers.
--   3. Ghosts: a deck of at least 1 and at most 40 cards, no card more than 8 times, and at most 3 ghosts per player
--      per floor (the oldest goes), so one player never fills a floor's newest ghosts.
--   4. Cheap checks (owner, rate, size) run before any scan of a save's JSON or a ghost's deck.
--   5. Ghosts show the day they were filed (filed_on), never the exact time.
-- The word lists below are content/agent-names.json "moderation" (tests/platform/supabase-policies.test.mjs keeps them equal).

create schema if not exists extensions;
create extension if not exists unaccent with schema extensions;

-- The fold. Immutable (the dictionary is fixed), so it can key a unique constraint.
create or replace function public.paper_fu_fold(name text) returns text
language sql immutable parallel safe set search_path = '' as $$
  select translate(lower(extensions.unaccent('extensions.unaccent'::regdictionary,
           replace(replace(coalesce(name, ''), 'ı', 'i'), 'İ', 'I'))), '01345789', 'oieastbg')
$$;
-- A handle's key: the fold with every separator stripped ("Ink.Wolf", "ink wolf" and "1nk-W0lf" share one).
create or replace function public.paper_fu_name_key(name text) returns text
language sql immutable parallel safe set search_path = '' as $$
  select regexp_replace(public.paper_fu_fold(name), '[^a-z0-9]+', '', 'g')
$$;

-- Whether the word lists refuse a name: its folded words (runs of single letters joined, "f u c k" is one word), the
-- whole folded key for the roots and reserved names, and the digit runs of the name as typed for the numbers.
create or replace function public.paper_fu_name_refused(name text) returns boolean
language plpgsql immutable set search_path = '' as $$
declare
  pieces text[] := regexp_split_to_array(public.paper_fu_fold(name), '[^a-z0-9]+');
  words text[] := array[]::text[];
  spelled text := '';
  piece text;
  key text := public.paper_fu_name_key(name);
  blocked_words text[] := array['ass', 'arse', 'asses', 'dick', 'dicks', 'cock', 'cocks', 'prick', 'sex', 'sexy', 'nude', 'nudes',
          'naked', 'horny', 'tit', 'tits', 'titty', 'boob', 'boobs', 'anal', 'anus', 'cum', 'semen', 'rape',
          'raped', 'spic', 'chink', 'kike', 'dyke', 'fag', 'fags', 'heil', 'kys', 'kms', 'jihad', 'crap',
          'hoe', 'hoes', 'thot', 'nut', 'nuts', 'milf', 'dildos', 'coon', 'gook', 'wetback', 'beaner', 'negro',
          'homo', 'lesbo', 'incel'];
  blocked_roots text[] := array['fuck', 'shit', 'cunt', 'nigger', 'nigga', 'faggot', 'bitch', 'whore', 'slut', 'rapist', 'nazi',
          'hitler', 'porn', 'penis', 'vagina', 'dildo', 'wank', 'twat', 'bastard', 'asshole', 'jackass',
          'cocksuck', 'retard', 'molest', 'pedophile', 'paedophile', 'tranny', 'kkk', 'jizz', 'pussy', 'piss',
          'suicide', 'terrorist', 'dickhead', 'blowjob', 'handjob', 'orgasm', 'masturbat', 'ejaculat',
          'erection', 'genital', 'testicle', 'scrotum', 'boner'];
  blocked_numbers text[] := array['69', '420', '1488', '8008', '6969', '80085', '58008'];
  reserved_words text[] := array['admin', 'admins', 'administrator', 'moderator', 'moderators', 'mod', 'mods', 'staff', 'support',
          'official', 'officials', 'system', 'sysadmin', 'sysop', 'root', 'owner', 'developer', 'developers',
          'dev', 'devs', 'gm', 'helpdesk', 'anthropic', 'claude', 'null', 'undefined', 'bot'];
  reserved_roots text[] := array['admin', 'moderator', 'official', 'anthropic'];
  reserved_names text[] := array['paperfu', 'paperfuagent', 'fieldagent', 'dojoagent', 'agent', 'player', 'player1', 'player2',
          'guest', 'anonymous', 'unknown', 'deleted', 'deleteduser', 'everyone', 'here', 'you', 'me',
          'department', 'thedepartment', 'sensei', 'dojodeckbuilder'];
begin
  foreach piece in array pieces loop
    continue when piece = '';
    if char_length(piece) = 1 then spelled := spelled || piece; continue; end if;
    if spelled <> '' then words := words || spelled; spelled := ''; end if;
    words := words || piece;
  end loop;
  if spelled <> '' then words := words || spelled; end if;
  return exists (select 1 from regexp_matches(coalesce(name, ''), '[0-9]+', 'g') as run where ltrim(run[1], '0') = any (blocked_numbers))
    or exists (select 1 from unnest(words) as word where word = any (blocked_words) or word = any (reserved_words)
               or exists (select 1 from unnest(reserved_roots) as root where word like root || '%' or word like '%' || root))
    -- A root, its letters stretched ("fuuuck"), anywhere in a word or across the separators of the whole key.
    or exists (select 1 from unnest(blocked_roots) as root, unnest(words || key) as word
               where word ~ regexp_replace(root, '(.)', '\1+', 'g'))
    or array_to_string(words, '') = any (reserved_names) or key = any (reserved_names);
end $$;
revoke all on function public.paper_fu_fold(text) from public, anon;
revoke all on function public.paper_fu_name_key(text) from public, anon;
revoke all on function public.paper_fu_name_refused(text) from public, anon, authenticated;

-- name_key becomes the fold's key, set by the profile check (players never write it). Existing profiles are keyed
-- again, and any two that now share a handle, or hold a blocked number, are given a free number.
alter table public.agent_profiles drop constraint if exists agent_profiles_handle_unique;
alter table public.agent_profiles drop constraint if exists agent_profiles_number_allowed;
alter table public.agent_profiles drop column if exists name_key;
alter table public.agent_profiles add column name_key text;
alter table public.agent_profiles disable trigger agent_profiles_check;
update public.agent_profiles set name_key = public.paper_fu_name_key(display_name);
do $$
declare
  clash record;
  free integer;
begin
  for clash in
    select profile.user_id, profile.name_key from public.agent_profiles as profile
    where profile.discriminator = any (array[69, 420, 1488, 8008, 6969])
       or exists (select 1 from public.agent_profiles as other where other.name_key = profile.name_key
                  and other.discriminator = profile.discriminator and other.created_at < profile.created_at)
  loop
    select number into free from generate_series(1, 9999) as number
      where number <> all (array[69, 420, 1488, 8008, 6969])
        and not exists (select 1 from public.agent_profiles as taken where taken.name_key = clash.name_key and taken.discriminator = number)
      order by random() limit 1;
    update public.agent_profiles set discriminator = free where user_id = clash.user_id;
  end loop;
end $$;
alter table public.agent_profiles enable trigger agent_profiles_check;
alter table public.agent_profiles alter column name_key set not null;
alter table public.agent_profiles add constraint agent_profiles_handle_unique unique (name_key, discriminator);
alter table public.agent_profiles add constraint agent_profiles_number_allowed check (discriminator <> all (array[69, 420, 1488, 8008, 6969]));
revoke select on table public.agent_profiles from authenticated;
grant select (display_name, discriminator, name_key, avatar, board_token) on table public.agent_profiles to authenticated;

-- The profile check, as in migration 2, with the fold: the key is set here, the word lists read the folded name, and a
-- blocked number is treated like a taken one (a free number is given instead).
create or replace function public.check_agent_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  free integer;
begin
  if me is null or new.user_id is distinct from me
     or coalesce((select auth.jwt()) ->> 'is_anonymous', 'false') <> 'false' then
    raise exception 'paper_fu_profile_not_yours' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' and old.updated_at > now() - interval '5 seconds' then
    raise exception 'paper_fu_profile_rate_limited' using errcode = 'P0001';
  end if;
  if char_length(new.display_name) > 24 or public.paper_fu_name_refused(new.display_name) then
    raise exception 'paper_fu_name_refused' using errcode = '22023';
  end if;
  if tg_op = 'INSERT' then
    new.created_at := now();
  else
    new.user_id := old.user_id;
    new.created_at := old.created_at;
  end if;
  new.name_key := public.paper_fu_name_key(new.display_name);
  if new.discriminator = any (array[69, 420, 1488, 8008, 6969])
     or exists (select 1 from public.agent_profiles as taken where taken.name_key = new.name_key
                and taken.discriminator = new.discriminator and taken.user_id <> new.user_id) then
    select number into free from generate_series(1, 9999) as number
      where number <> all (array[69, 420, 1488, 8008, 6969])
        and not exists (select 1 from public.agent_profiles as taken where taken.name_key = new.name_key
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

-- Saves: the owner, the rate and the size are checked before any scan of the save's JSON.
create or replace function public.check_player_save() returns trigger
language plpgsql security invoker set search_path = '' as $$
declare
  me uuid := (select auth.uid());
begin
  if me is null or new.user_id is distinct from me
     or coalesce((select auth.jwt()) ->> 'is_anonymous', 'false') <> 'false' then
    raise exception 'paper_fu_save_not_yours' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' then
    if old.updated_at > now() - interval '5 seconds' then
      raise exception 'paper_fu_save_rate_limited' using errcode = 'P0001';
    end if;
    if new.revision is distinct from old.revision + 1 then
      raise exception 'paper_fu_save_conflict' using errcode = 'P0001';
    end if;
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
    new.user_id := old.user_id;
    new.created_at := old.created_at;
  end if;
  new.updated_at := now();
  return new;
end $$;
revoke all on function public.check_player_save() from public, anon, authenticated;

-- Ghosts: the day filed, never the time. Players read filed_on; created_at stays for the caps and the oldest-out.
alter table public.ladder_ghosts add column if not exists filed_on date;
update public.ladder_ghosts set filed_on = (created_at at time zone 'utc')::date where filed_on is null;
alter table public.ladder_ghosts alter column filed_on set default (now() at time zone 'utc')::date;
alter table public.ladder_ghosts alter column filed_on set not null;
create index if not exists ladder_ghosts_by_floor_day on public.ladder_ghosts (floor, filed_on desc);
revoke select on table public.ladder_ghosts from authenticated;
grant select (id, handle, floor, fighter, deck, run_seed, filed_on) on table public.ladder_ghosts to authenticated;

-- File a ghost: the cheap checks first (signed in, one every 30 seconds, the deck's size), then the deck's cards
-- (at most 8 of any), then the row. Oldest out past 50 per player, and past 3 per player on one floor.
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
  if ghost_deck is null or array_ndims(ghost_deck) is distinct from 1 or cardinality(ghost_deck) < 1 or cardinality(ghost_deck) > 40
     or octet_length(array_to_string(ghost_deck, ',', '?')) > 40 * 33 then
    raise exception 'paper_fu_ghost_invalid' using errcode = '22023';
  end if;
  if exists (select 1 from unnest(ghost_deck) as card group by card having count(*) > 8) then
    raise exception 'paper_fu_ghost_invalid' using errcode = '22023';
  end if;
  insert into public.ladder_ghosts (user_id, handle, floor, fighter, deck, run_seed)
    values (me, (select profile.display_name from public.agent_profiles as profile where profile.user_id = me),
            ghost_floor, ghost_fighter, ghost_deck, ghost_seed)
    returning id into filed;
  delete from public.ladder_ghosts where id in (
    select mine.id from public.ladder_ghosts as mine where mine.user_id = me and mine.floor = ghost_floor
    order by mine.created_at desc, mine.id offset 3);
  delete from public.ladder_ghosts where id in (
    select mine.id from public.ladder_ghosts as mine where mine.user_id = me order by mine.created_at desc, mine.id offset 50);
  return filed;
end $$;
revoke all on function public.file_ladder_ghost(integer, text, text[], bigint) from public, anon, authenticated;
grant execute on function public.file_ladder_ghost(integer, text, text[], bigint) to authenticated;
