# Friend duels on Supabase: live matches, "your turn" matches, and postcards

Tommy (2026-12-11): "maybe now that we will be using supabase we can do this better and live? Postcard matches are fine
in theory but they are super taxing having to send the link back and forth, so we need to figure that part out quick."

This is a plan, not a build. It needs the owner's Supabase project (`docs/supabase-setup.md`), and nothing here changes
the deterministic engine. Background: `docs/accounts-plan.md`
(why Supabase), `docs/platform-plan.md` (the storage adapter and cloud saves this builds on).

## The short version (read this first)

- **Two signed-in friends stop swapping links.** You pick a friend (by their agent name, or one link sent once), and
  the duel lives on the server for both of you, on every device you sign in on.
- **Live when you are both on.** If both of you have the duel open, moves appear on the other phone in well under a
  second. Only your choices travel ("played Spinning Hook Kick", "blocked high"), never the whole game. Each phone runs
  the same engine on the same choices, so both tables stay identical, exactly as replays and postcards work today.
- **"Your turn" when you are not.** Close the app and the duel simply waits. When your friend moves, the Friends page
  and the Field Agent menu say "Your turn"; later, an opt-in phone notification can say it too.
- **A dropped phone never loses a match.** If a phone locks, the train goes into a tunnel or the battery dies, the duel
  pauses and picks up where it was. No timer ever ends a friend duel; only resigning does.
- **Postcards stay** for friends without an account, and the offline package keeps pass-and-play.
- **Cheating, honestly:** with this design a determined player could read the other player's hand with developer tools,
  because both phones hold the whole game. Forged moves, out-of-turn moves and rigged deals are blocked. For friends
  that is fine (friendlies pay no Merit, decision 110). Before anything competitive (leaderboards, online rewards), a
  server "referee" takes over the hidden cards. The steps are below.
- **Cost: $0** at our size on Supabase's free plan. Roughly 2,000 live matches and far more "your turn" matches a month
  fit in it.
- **Order:** groundwork that needs no server can start now; then "your turn" duels (they fix the link swapping); then
  live play on top of the same tables; then notifications; the referee only when results start to matter.

## What players see

| | Live duel | "Your turn" duel | Postcard duel (today) |
|---|---|---|---|
| Who | Two signed-in friends, both in the duel now | Two signed-in friends, any time | Anyone, no account |
| How moves travel | Supabase Realtime, under a second | Stored on the server; shown next time the app opens | A link per hand-off, through any messenger |
| Telling you it is your turn | The mat, instantly | Friends page, Field Agent menu, Home; opt-in push later | Your friend's message |
| Devices | Any device you sign in on | Any device you sign in on | The device that holds the duel |
| Defense windows | Asked live, like a match against the computer | Asked live if you are both on; otherwise standing orders | Standing orders or a postcard |

Live and "your turn" are **one duel with two speeds**, not two modes. A duel is live whenever both players are present
and drops back to "your turn" the moment one leaves. Nobody has to choose.

Starting one (Fight a Friend, signed in): **Pick a friend** (agent name and number, e.g. "Laminated Tiger #4821", from
the public profiles of migration 2) or **Share an invite link** (sent once, opens on the friend's device, they sign in
and pick their fighter). Signed-out players see today's postcard flow unchanged, with one line: "Sign in to skip the
links."

## How a live duel works

1. **The channel.** Each duel has a private Realtime channel, `duel:<duel id>`. Only the duel's two players can join it
   (a row-level security policy on Realtime, sketched below), and the project is set to refuse public channels.
2. **Presence.** On joining, each phone announces itself (`{ seat, device, visible }`). Both mats show a small
   presence stamp beside the opponent's name: "Here", "Away" (app in the background), "Offline". Presence is how the
   duel knows it is live, and how the timer knows to stop.
3. **A move.** When I decide something, my phone sends one small call to the database, `play_move`, carrying the move
   number, my seat, the decision (`{ kind: "action", action }` or `{ kind: "choice", optionId }`, the same `Decision`
   that saves and replays use), a short checksum of the table after the move, and which seat my engine says decides
   next. The database checks that I am a player in this duel, that it is my seat's move, and that the move number is
   the next one; it stores the move and broadcasts it on the channel. Clients never broadcast moves themselves, so a
   move on the channel has always passed those checks and is always in the move log.
4. **The other phone** applies the move with its own engine (`EngineSession.apply`), the same call that replays saved
   matches. If the engine accepts it and the checksums match, the mat animates it like any opponent move. If the
   engine refuses it, or the checksums differ, the duel stops with "These tables no longer match" and is marked for
   review instead of carrying on with two different games.
5. **What travels.** Measured on 30 seeded friend duels with this branch's engine: 108 to 255 decisions per match
   (median 177), about 12 KB of decisions in all (70 bytes each), over a median of 7 turns. A move message is well
   under 1 KB. A whole match replays from scratch in about 20 ms on a laptop.
6. **Same build, same game.** Both phones must run the same rules. The duel stores an **engine fingerprint** (a hash
   of the engine modules and the rules data they read, computed at build time; not the commit, so a deploy that only
   changes a page does not split anyone). A phone with a different fingerprint may still continue if its engine
   reproduces every checksum recorded so far; if not, it shows "Update the game to keep playing" with a reload button.
   The table revision stamps that already keep old saves replaying exactly (decision 231) make this rare.

Nothing here changes the engine. The session already treats "setup + decisions" as the whole game, and the mat
already draws any seat (`viewSeat`, decision 110).

## Reconnect and resume

The move log in the database is the truth; the channel is only a fast way to hear about new moves. Broadcast messages
are not stored, so a phone that was away never relies on having heard them.

- **On every return** (page visible again, network back, app resumed, socket rejoined) the phone asks for every move
  after the last one it applied, applies them in order, then resubscribes. A move heard twice is ignored by its number;
  a gap (move 41 arrives before 40) triggers the same fetch.
- **Phones kill sockets in the background.** Mobile browsers, and an Android app built with Capacitor, close or freeze
  WebSockets when the screen locks. That is expected, not an error: the return fetch covers it.
- **Every device of mine** sees the same duel. If I move on my tablet, my phone catches up on its next return. Two of
  my devices moving at once is harmless: the database accepts the first move number and refuses the second, and the
  loser simply fetches and replays.
- **Local copy.** Each device keeps the duel's setup and decisions through the storage adapter, so an open duel can be
  looked at offline and a move made offline is sent when the network returns (refused cleanly if the friend moved
  first, which cannot happen on my own turn).

## The timer: never punishes a dropped phone

Rules for friend duels, in order:

1. **No timer ends a match.** Only "Resign" ends a duel early. There is no forfeit by time, ever, in friend duels.
2. **The clock only runs while the player is here.** A soft turn clock (a paper clip slowly closing, 90 seconds for a
   turn, 20 seconds for a defense window) shows only while the player to move is present and their app is visible. It
   pauses the instant presence drops.
3. **When it runs out, nothing happens to the slow player.** The waiting friend is offered "Carry on later" (the duel
   drops to "your turn" speed and both go about their day) and "Nudge" (a gentle "your move" on the other screen). The
   clock never plays a card for anyone.
4. **Defense windows while away.** A friend who goes offline mid-turn is not left blocking the other: their windows are
   answered by the standing orders they chose at the start (today's "auto" / "ask", decision 110), shown on both
   screens. With "ask", the duel waits for them like any "your turn" duel. Auto battle stays off for any seat another
   person plays (decision 249).
5. **Long silence.** After 7 days without a move, the waiting player may "File it away" (no result for either side)
   or keep waiting. Nothing is ever decided against a player who simply was not there.
6. **Later, opt-in only:** a "speed table" with a chess-style time bank, offered only when both agree, and even then a
   disconnect freezes the bank for up to 2 minutes and the match pauses rather than ends.

With reduced motion on, the clock is a plain number, with no closing animation.

## "Your turn" duels without link swapping

- **Matches are rows.** A `duels` row per match (its two players, setup, status, whose move it is) and a `duel_moves`
  row per decision, both protected by row-level security: only the two players can read them, and nobody writes them
  directly; every change goes through small database functions that check identity, turn and order.
- **The inbox.** The Friends page lists duels from the server: "Your turn", "Their turn", "Finished", with the round
  and the last move. The Field Agent menu and Home's friends band carry a count ("2 duels waiting for you"). Opening a
  duel plays back what happened since you last looked, at 2x with Skip (the postcard plan's Step 1 replay).
- **Live pings while the app is open.** Each player listens on a private `player:<user id>` channel; `play_move` sends
  "your turn" there, so the badge updates without polling.
- **Push notifications, later and opt-in.** Web push from an Edge Function (free; its private signing key is a
  Supabase secret, never in the repository). On iPhone, web push only reaches a site added to the Home Screen
  (iOS 16.4 and later); on Android it works in Chrome and in an installed app. A Capacitor Android app would use the
  same server side with Firebase Cloud Messaging. Never the only channel: the inbox always shows it too.
- **Finished matches are compacted.** When a duel ends, its moves are folded into one `decisions` array on the duel row
  and the move rows are deleted, so a finished match costs one row (about 12 KB before Postgres compresses it). It can
  then be watched as a replay on both devices.

## Postcards stay

- Players without an account (or on the offline package, which never signs in) keep today's invite and postcard
  links, unchanged and still compatible.
- A signed-in player who invites a signed-out friend is offered the postcard flow, with "Ask them to sign in to skip
  the links".
- The postcard redesign's Step 1 (one postcard per turn, short links, a replay on open) is still worth doing for these
  players; it shares the replay and the move-checking code with this plan.

## Cheating: an honest analysis

**What the client knows.** The engine is deterministic and seeded (`engine/rng.mjs`). Whoever has the seed and the
decisions can compute every shuffle, both hands, every future draw, every Market refill and every roll. In a design
where both phones run the engine, both phones hold all of that. A player who opens developer tools, or reads the
seed from the network, can see the opponent's hand and the next cards of both decks. No amount of hiding it in the
interface changes that.

**The seed is also guessable from play.** The generator has 32 bits of state. Even if the server kept the seed secret,
a player could try all 4.3 billion seeds offline against the cards they have seen dealt and find the right one in
minutes. Hiding cards for real therefore needs both a server that holds the state and a generator whose seed cannot be
recovered from what one seat sees.

| Level | What it is | Stops | Does not stop | Cost |
|---|---|---|---|---|
| 0: postcards today | Open game; each device holds and can edit the whole match | Nothing beyond "the postcard must replay" | Editing history, reading hands, seed picking | None |
| **1: checked moves (do this first)** | The database deals the seed after both fighters are locked; only the database stores and broadcasts moves; each move is stamped with the player's verified seat and the next move number; both engines check every move and every checksum | Moves for the other player, moves out of turn or out of order, rewriting history, choosing a lucky seed, choosing a fighter for a known seed | Reading the opponent's hand or upcoming draws; a bot helping a player | Small; part of milestone 2 |
| 2: referee | An Edge Function replays each move with the same engine (it is framework-free JavaScript and runs in Deno) before the database accepts it; the server records the result | Illegal moves reaching the other phone; disputed results; a winner claimed by one phone alone | Reading hidden cards | One function call per move; free tier covers it |
| 3: hidden hands | The referee holds the whole match; each phone receives only what its seat may see (its own hand, public zones, counts); the seed is revealed at the end so replays and both players can verify the match | Reading the opponent's hand or deck | A bot helping a player (no game can stop that) | Large: a per-seat view of the game for the mat, a cryptographic per-match generator stamped as a new table revision so every old match still replays, and a round trip to the server for every decision |

A Postgres function suits Level 1 (dealing, turn and order checks), but not Levels 2 and 3: the engine is JavaScript,
and Supabase is retiring the extension that ran JavaScript inside Postgres. The referee belongs in an Edge Function.

**What to do first for friends: Level 1.** Friendlies pay no Merit and touch no leaderboard, so reading a friend's hand
gains bragging rights at best, and a friend who does it is a social problem rather than a technical one. Level 1 stops
the cheats that would ruin a match (forged or out-of-turn moves, rigged deals) at almost no cost and with no engine
change. Level 2 is the gate before any online result counts for anything (ranked play, public boards, rewards). Level 3
is only worth it for play between strangers.

## Free-tier limits and costs

Prices and limits are as last known (2025); confirm them at supabase.com/pricing and in the Realtime limits page before
milestone 3.

| | Free plan | Our use |
|---|---|---|
| Realtime concurrent connections | 200 | One per player with the app open (the duel and inbox channels share it): about 100 live duels at the same moment |
| Realtime messages | 2 million a month; 100 a second | A live match is about 180 moves, each counted on sending and on delivery, plus presence: budget about 1,000 messages a match, so about 2,000 live matches a month |
| Broadcast message size | 256 KB | Under 1 KB per move |
| Database | 500 MB | A finished, compacted match is about 12 KB before compression: tens of thousands of matches. Prune finished duels older than a year, or keep each player's last 100 |
| Edge Functions (push, later the referee) | 500,000 calls a month | Push: one call per "your turn". Referee: one per move, about 180 a match, so about 2,500 refereed matches a month free |
| Monthly signed-in players | 50,000 | Far above our size |
| Inactivity | A free project pauses after a week with no activity | Any sign-in or save is activity; a paused project resumes from the dashboard with its data intact |

**Costs.** $0 at hobby scale. If live play grows past the free plan, Pro is $25 a month (500 concurrent connections and
5 million messages included; further messages about $2.50 a million). Web push costs nothing. No paid service is
needed for anything in this plan, and the site keeps working with no Supabase settings at all: the duel features stay
hidden and postcards remain.

## Database sketch (migration 3, not to run yet)

A sketch to agree the shape. The real migration ships with milestone 2, in `docs/supabase-setup.md`, with the same
treatment as steps 2 and 2b: deny by default, explicit grants, forced row-level security, and checks in
`tests/platform/supabase-policies.test.mjs` that run it against a scratch Postgres and try to read another pair's duel, move out
of turn, replay a move number and listen on someone else's channel.

```sql
-- Migration 3 (friend duels), SKETCH. Needs step 2 and migration 2 (agent_profiles).
create table public.duels (
  id              uuid primary key default gen_random_uuid(),
  status          text not null default 'invited'
                  check (status in ('invited', 'active', 'finished', 'filed', 'declined', 'disputed')),
  player_a        uuid not null references auth.users (id) on delete cascade,   -- seat 0, the host
  player_b        uuid references auth.users (id) on delete cascade,            -- seat 1, set on accept
  invited         uuid references auth.users (id) on delete cascade,            -- a named friend; null for a link invite
  setup           jsonb not null check (octet_length(setup::text) <= 8000),    -- SessionSetup without the seed
  seed            bigint check (seed between 1 and 4294967295),                -- dealt by the database on accept
  fingerprint     text not null,                                               -- engine fingerprint at creation
  orders          text[] not null default array['ask', 'ask'],                 -- standing orders per seat
  move_count      integer not null default 0,
  to_move         uuid,                                                        -- whose "your turn" it is
  winner          smallint check (winner in (0, 1)),
  decisions       jsonb,                                                       -- the whole match, once compacted
  turn_started_at timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  check (player_b is null or player_b <> player_a)
);
create index duels_player_a on public.duels (player_a, status);
create index duels_player_b on public.duels (player_b, status);

create table public.duel_moves (
  duel_id    uuid not null references public.duels (id) on delete cascade,
  seq        integer not null check (seq >= 1),
  seat       smallint not null check (seat in (0, 1)),
  decision   jsonb not null check (octet_length(decision::text) <= 2000),
  state_hash text not null check (char_length(state_hash) <= 32),
  next_seat  smallint check (next_seat in (0, 1)),                             -- null: the mover's engine says it is over
  standing   boolean not null default false,                                 -- answered by the absent seat's standing orders
  created_at timestamptz not null default now(),
  primary key (duel_id, seq)
);

-- Deny by default; players read their own duels; nobody writes rows directly.
alter table public.duels enable row level security;
alter table public.duels force row level security;
alter table public.duel_moves enable row level security;
alter table public.duel_moves force row level security;
revoke all on table public.duels, public.duel_moves from public, anon, authenticated;
grant select on table public.duels, public.duel_moves to authenticated;

create policy "players read their duels" on public.duels for select to authenticated
  using ((select auth.uid()) in (player_a, player_b, invited));
create policy "players read their duel moves" on public.duel_moves for select to authenticated
  using (exists (select 1 from public.duels d where d.id = duel_id and (select auth.uid()) in (d.player_a, d.player_b)));

-- Every change goes through functions like this one (create_duel, peek_invite, accept_duel, resign_duel,
-- file_duel, report_mismatch follow the same pattern: no argument names another player's id; the caller comes from
-- the verified token). accept_duel deals the seed only once both fighters are locked, so nobody can pick a lucky
-- deal or pick a fighter for a known deal. create_duel caps open duels (about 30) and invites a day (about 20).
-- p_standing: I answer my absent friend's defense window with the standing orders they chose ("auto"). The move is
-- stamped with their seat and flagged, and their phone checks it is exactly what their orders would have answered.
create or replace function public.play_move(
  p_duel uuid, p_seq integer, p_decision jsonb, p_state_hash text, p_next_seat smallint,
  p_winner smallint default null, p_standing boolean default false
) returns void language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  d public.duels;
  my_seat smallint;
  move_seat smallint;
  next_player uuid;
begin
  select * into d from public.duels where id = p_duel for update;
  if d.id is null or me is null or me not in (d.player_a, d.player_b) then
    raise exception 'paper_fu_duel_not_yours' using errcode = '42501';
  end if;
  if d.status <> 'active' then raise exception 'paper_fu_duel_closed' using errcode = 'P0001'; end if;
  if p_seq <> d.move_count + 1 then raise exception 'paper_fu_duel_out_of_order' using errcode = 'P0001'; end if;
  my_seat := case when me = d.player_a then 0 else 1 end;
  move_seat := case when p_standing then 1 - my_seat else my_seat end;
  if d.to_move is distinct from (case move_seat when 0 then d.player_a else d.player_b end)
     or (p_standing and d.orders[move_seat + 1] <> 'auto') then
    raise exception 'paper_fu_duel_not_your_move' using errcode = 'P0001';
  end if;
  next_player := case p_next_seat when 0 then d.player_a when 1 then d.player_b end;

  insert into public.duel_moves (duel_id, seq, seat, decision, state_hash, next_seat, standing)
  values (p_duel, p_seq, move_seat, p_decision, p_state_hash, p_next_seat, p_standing);
  update public.duels set
    move_count = p_seq,
    to_move = next_player,
    status = case when p_winner is null then 'active' else 'finished' end,
    winner = p_winner,
    turn_started_at = case when next_player is distinct from d.to_move then now() else turn_started_at end,
    updated_at = now()
  where id = p_duel;

  -- The move goes to both players' duel channel; "your turn" to the next player's own channel.
  perform realtime.send(
    jsonb_build_object('seq', p_seq, 'seat', move_seat, 'standing', p_standing, 'decision', p_decision,
                       'stateHash', p_state_hash, 'nextSeat', p_next_seat, 'winner', p_winner),
    'move', 'duel:' || p_duel::text, true);
  if next_player is not null and next_player <> me then
    perform realtime.send(jsonb_build_object('duel', p_duel), 'your-turn', 'player:' || next_player::text, true);
  end if;
end $$;
revoke all on function public.play_move(uuid, integer, jsonb, text, smallint, smallint, boolean) from public, anon;
grant execute on function public.play_move(uuid, integer, jsonb, text, smallint, smallint, boolean) to authenticated;

-- Realtime: private channels only (Realtime settings: turn off public access). A player may listen on their own
-- duels' channels and their own player channel, and may send presence (never broadcast) on their duels' channels.
create or replace function public.may_listen(topic text) returns boolean
language sql stable security definer set search_path = '' as $$
  select topic = 'player:' || (select auth.uid())::text
      or exists (select 1 from public.duels d
                 where topic = 'duel:' || d.id::text and (select auth.uid()) in (d.player_a, d.player_b));
$$;
create or replace function public.may_announce(topic text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.duels d
                 where topic = 'duel:' || d.id::text and (select auth.uid()) in (d.player_a, d.player_b)
                   and d.status in ('active', 'finished'));
$$;
revoke all on function public.may_listen(text), public.may_announce(text) from public, anon;
grant execute on function public.may_listen(text), public.may_announce(text) to authenticated;

create policy "players listen on their channels" on realtime.messages for select to authenticated
  using (realtime.messages.extension in ('broadcast', 'presence') and public.may_listen((select realtime.topic())));
create policy "players announce presence in their duels" on realtime.messages for insert to authenticated
  with check (realtime.messages.extension = 'presence' and public.may_announce((select realtime.topic())));

-- Housekeeping (pg_cron, available on the free plan): delete invites nobody accepted within 7 days; compact finished
-- duels (moves folded into duels.decisions, move rows deleted); prune per the retention rule chosen by the owner.
```

What the database deliberately does **not** do at Level 1: run the engine. It trusts the mover's `next_seat`,
`state_hash` and `winner` only as far as the other phone agrees. If a cheater claims the turn passes back to them,
or claims a win, the honest phone's engine disagrees, calls `report_mismatch`, and the duel becomes `disputed` with no
result recorded. The same goes for a standing-order answer: the absent player's phone recomputes what their orders
would have answered (today's best-block policy is deterministic) and disputes anything else, and a standing answer is
only accepted for a seat whose orders are "auto". At Level 2 the referee checks all of this before the row is written.

## In the code (when built)

- **`app/duel-protocol.ts`, pure and tested, no network:** the move envelope; `applyRemoteMove(session, move)`
  returning `applied`, `duplicate`, `gap` or `mismatch`; the table checksum; when the soft clock runs; when a duel is
  live. The service is injected, as `app/platform/cloud-sync.ts` does it, so tests drive two simulated devices over a fake
  channel that drops, repeats and reorders messages (the postcard test already plays a whole duel between two
  simulated devices).
- **`app/duel-service.ts`:** the RPC calls on the existing fetch client (`app/platform/cloud-supabase.ts`), plus the Realtime
  connection. Recommendation: load the official `@supabase/realtime-js` (MIT) lazily, only in the duel chunk, rather
  than hand-writing the channel protocol: heartbeats, rejoin back-off, token refresh on an open socket and presence
  diffing are where hand-written clients fail. Budget it, and measure the chunk in milestone 3. Nothing loads before
  sign-in, as today.
- **Content-Security-Policy:** `scripts/lib/app-shell.mjs` allows `https://<project host>` today; add
  `wss://<project host>` for Realtime.
- **Engine fingerprint:** a build step hashes the engine modules and the rules data they read; tests fail if it is
  missing from a build.
- **Unchanged:** `engine/`, canonical JSON, `app/play/play-setup.tsx` contracts, `EngineSession` (already "setup + decisions"),
  postcard codes (PFI1 / PFP1).
- **Interface rules:** light and dark designed together; phone first (390x844, 360x780, 430x932); 44px targets; the
  presence stamp and clock are announced politely to screen readers ("Your friend is away; the clock is paused");
  reduced motion stills the clock and the incoming-move animations; settings for push stay behind the Field Agent menu.

## Milestones

| | What | Needs | Size |
|---|---|---|---|
| **M0** | Owner: Supabase project and sign-in (`docs/supabase-setup.md`), migration 2 for agent profiles; answer the questions below | Owner, about an hour | - |
| **M1** | Groundwork, no server: `duel-protocol.ts` with tests (checked moves, checksums, gaps, repeats, mismatches, two simulated devices over a lossy fake channel), the engine fingerprint, the soft-clock rules as pure functions | Nothing; can start now | 2 to 3 days |
| **M2** | "Your turn" duels: migration 3 with policy tests against scratch Postgres; invite by agent name or by one link; the server inbox on the Friends page; badges in the Field Agent menu and on Home; replay of what happened since you looked; compaction; postcards unchanged for signed-out players. **This ends the link swapping.** | M0, M1 | about a week |
| **M3** | Live: private channel, presence stamps, instant moves, reconnect and resume, the soft clock, "Carry on later", CSP `wss`; owner smoke test on two real phones | M2 | about a week |
| **M4** | Notifications: opt-in web push through an Edge Function (key as a Supabase secret), the setting behind the Field Agent menu | M2 | 3 to 4 days |
| **M5** | Referee (Level 2), only before results count for anything: an Edge Function replays every move and records the result | M3, an owner decision | 1 to 2 weeks |
| **M6** | Hidden hands (Level 3), only for play between strangers | M5, an owner decision | 3 weeks or more |

Every milestone: `npm test` and `npm run build` pass, both themes and three phone sizes checked, then a commit.

## Questions for the owner

1. Approve Level 1 (checked moves, open information) for friend duels, with the referee only before any ranked or
   rewarded online play?
2. Invites: by agent name and by link (recommended), or links only at first?
3. The soft clock: 90 seconds a turn and 20 seconds a defense window, never ending a match. Right numbers?
4. Retention of finished duels: one year, or each player's last 100?
5. Realtime client: the official `@supabase/realtime-js`, loaded only for duels (recommended), or a hand-written one to
   keep zero dependencies?
6. Should friend duels ever pay anything (Merit, stamps)? Today they do not; if they start to, the referee (M5) comes
   first.
