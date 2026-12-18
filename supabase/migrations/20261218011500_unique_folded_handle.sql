-- Migration 5b (applied 2026-12-18): the database itself refuses two look-alike handles on the same number.
-- check_agent_profile() moves a colliding handle to a free number, but two sign-ups racing each other could both
-- pass that check before either commits; this index makes the second one fail with 23505 instead.
create unique index if not exists agent_profiles_folded_handle_unique
  on public.agent_profiles (public.paper_fu_fold_name(display_name), discriminator);
