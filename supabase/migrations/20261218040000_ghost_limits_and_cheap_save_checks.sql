-- Migration 6 (NOT applied; the lead applies it). The parts of PR #64's "Migration 4" that Migration 5 did not cover,
-- written against the live definitions read on 2026-12-18. Safe to run again.
-- 1. Saves: the rate and revision checks run before any scan of the save's JSON (the owner and size checks already did).
-- 2. Ghosts: a deck of 1 to 40 cards with no card more than 8 times, checked before the row is written, and at most 3
--    ghosts per player on one floor (the oldest goes), on top of the existing 50 per player.
-- Covered by Migration 5 and left out here: the name fold, the blocked numbers, the folded-handle uniqueness.
-- Left out on purpose: Migration 4's filed_on column (ghosts showing the day, not the time). The client still reads and
-- orders ghosts by created_at, so that change needs a client change in the same release.

create or replace function public.check_player_save() returns trigger
language plpgsql set search_path = '' as $function$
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
end $function$;
revoke execute on function public.check_player_save() from public, anon, authenticated;

create or replace function public.file_ladder_ghost(ghost_floor integer, ghost_fighter text, ghost_deck text[], ghost_seed bigint) returns uuid
language plpgsql security definer set search_path = '' as $function$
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
end $function$;
revoke execute on function public.file_ladder_ghost(integer, text, text[], bigint) from public, anon;
grant execute on function public.file_ladder_ghost(integer, text, text[], bigint) to authenticated;
