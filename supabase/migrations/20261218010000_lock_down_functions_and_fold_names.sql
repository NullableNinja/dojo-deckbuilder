-- Migration 5 (applied 2026-12-18 by Claude through the Supabase connector, owner-approved).
-- 1. No function in public is callable by anon or by PUBLIC; only the five community RPCs stay callable by
--    signed-in players (they already check auth.uid(), refuse anonymous sessions and pin search_path = '').
-- 2. rls_auto_enable (an event-trigger function) is not callable by anyone through the API; the event trigger
--    still fires because trigger functions do not need EXECUTE.
-- 3. New functions in public start private (default privileges).
-- 4. A player-chosen discriminator can no longer be one of the blocked numbers.
-- 5. Names are folded (accents, look-alike digits and symbols, separators) before the word-list check and before
--    the "same name, same number" impersonation check, so "Adm1n", "a.d.m.i.n" and "Ádmin" are all caught.

revoke execute on all functions in schema public from public, anon;
revoke execute on function public.rls_auto_enable() from authenticated;

grant execute on function public.delete_my_account() to authenticated;
grant execute on function public.file_ladder_ghost(integer, text, text[], bigint) to authenticated;
grant execute on function public.file_pack_pulls(text[]) to authenticated;
grant execute on function public.file_rivalry_kos(text, integer) to authenticated;
grant execute on function public.rivalry_standings() to authenticated;

alter default privileges in schema public revoke execute on functions from public, anon;

alter table public.agent_profiles drop constraint if exists agent_profiles_discriminator_not_blocked;
alter table public.agent_profiles add constraint agent_profiles_discriminator_not_blocked
  check (discriminator <> all (array[69, 420, 1488, 8008, 6969]));

-- Lower-case, map accented and look-alike characters to plain letters, then keep letters only.
create or replace function public.paper_fu_fold_name(raw text) returns text
language sql immutable set search_path = '' as $$
  select regexp_replace(
           translate(lower(coalesce(raw, '')),
                     'àáâãäåāăąçćčďèéêëēėęěìíîïīįıñńňòóôõöøōőŕřśšşťùúûüūůűųýÿžźż0134578@$!|',
                     'aaaaaaaaacccdeeeeeeeeiiiiiiinnnoooooooorrssstuuuuuuuuyyzzzoieastbasil'),
           '[^a-z]', '', 'g')
$$;
revoke execute on function public.paper_fu_fold_name(text) from public, anon, authenticated;

create or replace function public.check_agent_profile() returns trigger
language plpgsql security definer set search_path = '' as $function$
declare
  me uuid := (select auth.uid());
  name_words text[] := regexp_split_to_array(lower(new.display_name), '[ ''._-]+');
  folded text := public.paper_fu_fold_name(new.display_name);
  free integer;
  blocked_words constant text[] := array['ass', 'arse', 'asses', 'dick', 'dicks', 'cock', 'cocks', 'prick', 'sex', 'sexy',
    'nude', 'nudes', 'naked', 'horny', 'tit', 'tits', 'titty', 'boob', 'boobs', 'anal',
    'anus', 'cum', 'semen', 'rape', 'raped', 'spic', 'chink', 'kike', 'dyke', 'fag',
    'fags', 'heil', 'kys', 'kms', 'jihad', 'crap', 'hoe', 'hoes', 'thot', 'nut',
    'nuts', 'milf', 'dildos', 'coon', 'gook', 'wetback', 'beaner', 'negro', 'homo',
    'lesbo', 'incel', 'admin', 'admins', 'administrator', 'moderator', 'moderators',
    'mod', 'mods', 'staff', 'support', 'official', 'officials', 'system', 'sysadmin',
    'sysop', 'root', 'owner', 'developer', 'developers', 'dev', 'devs', 'gm',
    'helpdesk', 'anthropic', 'claude', 'null', 'undefined', 'bot'];
  blocked_stems constant text[] := array['fuck', 'shit', 'cunt', 'nigger', 'nigga', 'faggot', 'bitch', 'whore', 'slut',
    'rapist', 'nazi', 'hitler', 'porn', 'penis', 'vagina', 'dildo', 'wank', 'twat',
    'bastard', 'asshole', 'jackass', 'cocksuck', 'retard', 'molest', 'pedophile',
    'paedophile', 'tranny', 'kkk', 'jizz', 'pussy', 'piss', 'suicide', 'terrorist',
    'dickhead', 'blowjob', 'handjob', 'orgasm', 'masturbat', 'ejaculat', 'erection',
    'genital', 'testicle', 'scrotum', 'boner'];
  reserved_names constant text[] := array['paperfu', 'paperfuagent', 'fieldagent', 'dojoagent', 'agent', 'player', 'player1',
    'player2', 'guest', 'anonymous', 'unknown', 'deleted', 'deleteduser', 'everyone',
    'here', 'you', 'me', 'department', 'thedepartment', 'sensei', 'dojodeckbuilder'];
begin
  if me is null or new.user_id is distinct from me
     or coalesce((select auth.jwt()) ->> 'is_anonymous', 'false') <> 'false' then
    raise exception 'paper_fu_profile_not_yours' using errcode = '42501';
  end if;
  if exists (select 1 from unnest(name_words) as word where
       word = any (blocked_words)
       or word ~ any (blocked_stems)
       or word ~ any (array['^admin', '^moderator', '^official', '^anthropic', 'admin$',
         'moderator$', 'official$', 'anthropic$']))
     or folded ~ any (blocked_stems)
     or folded ~ any (array['^admin', '^moderator', '^official', '^anthropic', '^claude', 'admin$', 'moderator$', 'official$', 'anthropic$'])
     or folded = any (blocked_words)
     or array_to_string(name_words, '') = any (reserved_names)
     or folded = any (reserved_names)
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
  -- Look-alike handles ("AuntieParry" vs "Auntie.Parry" vs "AUNTIE_PÁRRY") count as the same name.
  if exists (select 1 from public.agent_profiles as taken
             where public.paper_fu_fold_name(taken.display_name) = folded
               and taken.discriminator = new.discriminator and taken.user_id <> new.user_id) then
    select number into free from generate_series(1, 9999) as number
      where number <> all (array[69, 420, 1488, 8008, 6969])
        and not exists (select 1 from public.agent_profiles as taken
                        where public.paper_fu_fold_name(taken.display_name) = folded
                          and taken.discriminator = number and taken.user_id <> new.user_id)
      order by random() limit 1;
    if free is null then
      raise exception 'paper_fu_name_full' using errcode = '23505';
    end if;
    new.discriminator := free;
  end if;
  new.updated_at := now();
  return new;
end $function$;
revoke execute on function public.check_agent_profile() from public, anon, authenticated;
