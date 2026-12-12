# Great Cleanup study: long pages, the Combo station, and the ten new ideas

Read-only study, Dec 12. Sources read from `origin/main` (82be3f5f, decision 325), `origin/mobile-audit` (f6bcb3a2,
`docs/mobile-audit/findings.md` "Owner calls: long pages"), `origin/ideas-10` (2e62f625, `docs/design/ideas-10/ideas.md`,
`research.md`, `app/ideas-lab/*`), plus `docs/design/pages/pages-plan.md` and `OWNER-ANSWERS.md`,
`docs/combo-redesign-options.md`, `content/editions/second-printing/learned-combos.json`, `app/mat/mat-view.ts`,
`app/mat/match-table.tsx`, `engine/game-base.mjs`, `app/mat/engine-session.ts`, `engine/positions.mjs`, `docs/supabase-setup.md`.

Framing used throughout: the owner's "one big interconnected cleanup" (code, repo, game). So every decision below
prefers **fewer surfaces, one shared component, one engine path**. Hard beta, one player: saves may be migrated, never
lost. One-engine rule: new rules are canonical JSON + a generic engine resolver; never a branch on a card ID or name.

Effort is given as **old agent-hours → real wall-clock** (real ≈ 1/30 of the old estimate).

---

## Decision 1. The long-pages owner calls (the doc the owner could not open)

The "long pages doc" is the **Owner calls: long pages** section of `docs/mobile-audit/findings.md` on
`origin/mobile-audit` (eight calls). The budget they are measured against is the trialled screen budget from
`docs/design/pages/pages-plan.md` Part 2 (task/hub ≤ 1.5 screens, reference ≤ 2.5, reading ≤ 4), which the owner
approved for a trial (OWNER-ANSWERS Q6). Shared parts already on main: `app/ui/file-sheet.tsx` (FileSheet),
`app/play/roster-strip.tsx` (RosterStrip), `app/ui/page-tabs.tsx` + `app/ui/pager-swipe.ts`, `npm run budget`.

| # | Call | Decision | Why (one line) |
|---|---|---|---|
| 1 | Corporate Ladder: once a run is active on a phone, drop hero + Timesheet, fold the 1-7 floor row into the status strip, compact fighter picker | **Yes, but the picker uses the shared `RosterStrip`, not new 64px rows** | Each stop's choice lands on screen one, and one roster component (pages-plan M11) is cleaner than a fourth picker layout. |
| 2 | Card Library: 3 columns under 430px, or a list view | **3 columns of compact tiles (art, name, cost); tap opens the inspector. No list view** | Cards are visual; a list view is a second layout to maintain forever. |
| 3 | Collection hubs + Forge home: fold Recently filed / Today's filing behind one More row; Forge mini card on steps 1-3, price folded into Next row | **Yes, as proposed** | Pure reflow, no information lost, dock drops 115 → ~64px. |
| 4 | Classic Story: compact act list, fighter grid in a sheet, action card as a bottom sheet | **No redesign: delete the Classic boards** (owner Dec 12: "Retire the old story boards") | Redesigning a screen that is being retired is waste; Story v2 (Saga) is the one Story. |
| 5 | Full Rules + Quick Start: one rules section per view with Next; one-line Quick Start hero on phones | **Yes** | Chapters are 5-11 screens against a 4-screen reading budget; the pager already exists. |
| 6 | Play setup for Tag and Boss: picked-team slots first, grid after search, top bar titled by format | **Yes** (and the "Quick Duel" title is a bug, fix it in the same PR) | Small, and it fixes a wrong label. |
| 7 | Tablet team rails: wider rail vs a team sheet | **Team sheet opened from the rail**; the rail shows three portraits with HP bars and no names | Stacking covered the fight stage (tried, reverted); a wider rail steals mat width; a FileSheet matches the phone pattern. |
| 8 | Task pages (Fight a Friend, Daily Bout, Play): By link / Open an invite as tabs under Pass and Play; Daily record + history behind "Your record" | **Yes** | Task pages have a 1.5-screen budget; these are 2.3-3.3 today. |

### Build tasks (one PR each unless noted; each: both themes, 360/390/820/1360, keyboard, reduced motion, `npm run build`, `npm test`, `npm run budget`)

- **LP-1 Ladder run view** (`app/ladder/ladder-page.tsx`, `app/ladder/ladder-stops-ui.tsx`, `app/ladder/ladder-map.tsx`, `ladder-*.css`):
  run-active phone layout, floor row in the status strip, `RosterStrip` picker. **Sequence after** the Ladder balance
  tweak and the Ladder/Story overlap decision (both touch these files). 6 → 0.2 h.
- **LP-2 Card Library 3-up** (`app/card-library*.tsx/css`): compact tile variant under 430px. 4 → 0.15 h.
- **LP-3 Collection + Forge fold** (collection hub, forge home/builder): More row, mini card, price in Next row. 5 → 0.2 h.
- **LP-4 Retire Classic Story boards** (cleanup, not layout): delete `app/story-act-map.tsx`, `story-board*.ts(x)`,
  `story-act-screen.ts` and the other classic-only modules after an import graph check; redirect classic routes to
  `#campaigns/story` with `replace`; one versioned save migration that keeps finished classic acts as Arc Ledger /
  Personnel credit (nothing lost); delete dead CSS and tests. 10 → 0.35 h. Coordinate with the Story v2 team (task 88).
- **LP-5 Rules pager + Quick Start hero** (`app/learn/rules-reader.tsx`, quick start): section-per-view with Next, sticky
  chapter select stays. 5 → 0.15 h.
- **LP-6 Tag/Boss setup** (`app/play/play-setup.tsx` setup part is presentation only here; keep its contract): slots first,
  format title. 2 → 0.1 h.
- **LP-7 Tablet team sheet** (`quick-duel-table.tsx` roster rail, `tablet-mat.css`): FileSheet from the rail.
  **Conflict hotspot** with the Combo-station removal and any idea that touches the mat: serialize. 4 → 0.15 h.
- **LP-8 Task page tabs** (`duel`, `daily-bout-ui.tsx`, play ticket): PageTabs + disclosure. 3 → 0.1 h.

Total ≈ 39 agent-h → ~1.3 h real. LP-2/3/5/6/8 can run in parallel (disjoint files); LP-1, LP-4, LP-7 are sequenced.

---

## Decision 2. The Combo station: **drop it** (do not build a Second Printing version)

**What is true on main.** The First Printing is retired for players (decisions 321-325). `offersCombosAtAscend` in
`app/mat/mat-view.ts` is true only for a table with a First Printing Combo Deck (`game.comboDeck`) or a seat with a
`comboOffered`/`learnedCombos` (First Printing fields). No live table can reach it now, so `ComboStation`
(`app/mat/match-table.tsx` ~line 1202), the `combo` desk view, the phone mat's `comboDesk` branch, and the engine's
`learn-combo` / `decline-combo` actions, `comboDeck`, `comboOffered`, `comboAttemptedThisTurn` and
`character.comboRevealChoice` (`engine/game-base.mjs`) are First Printing code with no player path. Decision 324's own note
says the new requirement line on that station is only covered by a unit test because the browser can never open it.

**Why drop, grounded in the SP rules.**
- `docs/combo-redesign-options.md` (the approved direction, decision 226, A + B) says in so many words: "Mat: **the
  Combo station leaves the Ascend desk**; the promotion moment offers the draft; a small Momentum meter on each fighter
  strip." The station's whole reason (spending Ascend Focus on a face-up Combo) is the problem that redesign removed.
- `learned-combos.json`: Combos are learned only by the **Belt-promotion draft** (1 of 3, forget on the same sheet) and
  the **quiet Breakthrough chip**, and used by **Momentum** (Hits and Blocks, cap 100), never Focus. None of that
  happens at Ascend, so an "SP Combo station" at Ascend would be a reference screen pretending to be a step.
- An SP version would duplicate what already exists: known Combos + requirement text in the loadout
  (`KnownCombos`), the Momentum meter on the strip, the draft on the Belt sheet, the Breakthrough chip.

**What the player still needs (fold into the drop PR, presentation only):**
1. The ∞ chip / Combos button reads "Combos 1/2 · Momentum 50/100" and opens the loadout scrolled to Known Combos, each
   with its printed requirement (`comboRequirementText`) and Momentum price, and a "ready" mark when affordable.
2. The Belt Check step on the Ascend desk shows "Promote → pick a new Combo (1 of 3)" as the promotion reward line, so
   the draft is discoverable before it happens.
3. A Field Manual "On the mat" entry already covers Momentum / Learned Combo / Breakthrough; link the chip to it.

**Build task CS-1 "Retire the Combo Deck in code"** (fits cut-over **M13**, retire in code): delete `ComboStation`,
`offersCombosAtAscend` (or make `ascendStations` return `["market","belt"]` constantly), the phone `comboDesk` branch,
the `combo` DeskView, combo-station CSS; delete the First Printing Combo Deck from `engine/game-base.mjs` (`comboDeck`,
`comboDiscard`, offer/return/learn/decline, the `learn-combo` legal action, its bot branch in `core.mjs` and
`difficulty.mjs`, `character.comboRevealChoice` if no SP character uses it — check data first, never by ID), keep the
save `toJSON` fields readable for one schema version (or bump `schemaVersion` with a migration that drops them).
Rewrite the test in `tests/engine/combo-learning.test.mjs` that asserts the First Printing still has a station.
Risks: replays/archives of First Printing matches already show the retired-match message (decision 325), so no replay
needs the deck; Kata archive positions must not reference `comboDeck` (grep). Effort 6 → 0.2 h. **Conflict hotspot:**
`quick-duel-table.tsx`, `phone-mat.tsx`, `engine/game-base.mjs`; run before LP-7 and before any mat idea.

---

## Decision 3. All ten new ideas, made to fit a simpler game

### The shape rule

The owner wants all ten, and also wants fewer, clearer modes. So **only one idea gets its own entry (Hiring Round, as a
Play format, not a Home tile)**. The other nine attach to surfaces that already exist:

| Surface | Ideas it gains |
|---|---|
| Play (formats and house rules) | Hiring Round (format), Hit Your Numbers (house rule "Quota"), Escalate to HR (house rule for friend duels) |
| Match result + Sensei's Review + Instant Replay | Redo the Meeting |
| Personnel File | Pay Grades (the per-fighter mastery ladder after the Gold Seal) |
| Corporate Ladder | Temp Agency **merged with** Exit Interview ("Former Employees": ghosts on the floors, including your own lost runs) |
| Home daily slot | Lost & Found |
| Department Bulletin (weekly / seasonal) | Office Pool (weekly bracket), Department Rivalry (season meter) |
| Job Board | Quota contracts (Hit Your Numbers as a contract kind; gives the Board variety if "dispatch a team" goes) |

This also helps the Ladder-vs-Story overlap worry: ghosts make the Ladder the **replayable, other-people** run, while
Story stays the **authored narrative** run.

### Shared foundations (Wave 0)

- **F1 Unified auto-play / take-over runtime** (separate study). Today the bot-stepping fan-out is in
  `app/mat/auto-runner.ts`, `live-bout.ts`, `saga-bout-play.ts`, `ladder-bout.ts`, `quarterly-review.ts`/`quarterly-coaching.ts`,
  `job-dispatch.ts`, `replay-reel.ts`, `away-sim.ts`, `forge-sparring.ts`, `kata-problems.ts` over
  `EngineSession.stepBots/runToEnd` and `engine/seat-control.mjs` controllers. Redo the Meeting, Office Pool, Temp
  Agency and Pay Grades should all sit on it. Do not start them before it lands.
- **F2 Scoring vocabulary** (`content/scoring.json` + `engine/scoring.mjs`, schema-validated like `rules.json`): a
  generic reader over the engine event log. A rule is `{ id, on: "attack"|"block"|"knockout"|..., where: { zone?,
  blocked?, minDamage?, lastOfRound? }, add: { perEvent?: n, ofDamage?: ratio, floor?: true } }`. No React functions, no
  card IDs. Consumers: Hit Your Numbers Perks, Rivalry contribution, Office Pool payouts, Job Board quota contracts.
- **F3 Run/draft module** (`engine/run/draft.mjs`, next to the Ladder's `engine/run/`): seeded "pick 1 of N from a
  pool filter" + "wins W / strikes S" run state, serializable, pure. Consumer: Hiring Round (and later Ladder draft stops).
- **F4 Ghost shape** (`engine/run/ghosts.mjs`): a ghost is `{ handle, fighter, deck: CatalogId[], floor, seed }`
  validated against the card pool (only legal deck card types, size caps, known IDs), turned into a Ladder opponent
  through `positions.seats[].deck`. Consumers: Temp Agency / Exit Interview, later cloud ghosts.
- **F5 One earn-rule PR** in `content/packs.json` `earnRules`: add every new idea's pay rule at once (zero by default,
  behind each idea's flag) so later PRs do not all conflict on the same JSON block.

F2 10 → 0.35 h, F3 6 → 0.2 h, F4 6 → 0.2 h, F5 2 → 0.1 h (F1 is costed by its own study).

### Idea by idea

**1. Hiring Round** (rank 1; M) — *Play format*, "Draft a temp deck, fight until 3 hires or 2 warning slips."
- Build: F3 draft (8 picks of 1-of-3 from Second Printing deck-legal cards, filtered by data not ID), picks enter via
  `positions.seats[0].deck`; bouts on the **real shared mat** (judges' issue: prototype ran bot-vs-bot) via the
  playtest routing; opponents get a seeded draft too (fairness: both sides drafted, bots draft with the difficulty
  policy). Run state saved as a versioned record; abandon = strike. Pay: Merit receipt per hire via F5; no collection
  needed (the point). Auto/take-over allowed per bout through F1.
- Open issues → fixes: reward numbers were faked → set by seeded sims (target: a 3-hire run ≈ a Ladder floor's Merit
  per minute); collection gate removed but must not out-earn Story → cap runs/day that pay full (like Story replay
  half-pay, decision 301).
- Size 28 → ~1 h. Depends F1, F3, F5. Files: new `app/hiring-round*.tsx`, Play setup format list, match result receipt.

**2. Redo the Meeting** (rank 2; S) — *result-screen action + Sensei's Review "Try this moment again" + Replay scrubber.*
- Build: `EngineSession.restore({ ...saved, decisions: saved.decisions.slice(0, N), control: [...control, { at: N,
  seat, controller: { kind: "person" } }] })` — the same mechanism Story's Take over already uses (decision 319).
  Sensei's `ReviewNote.at` is already the decision index, so its notes become jump points. The redo save is stamped
  `practice: true`: pays nothing, counts toward no stamps, records, Personnel, Daily, Story or Ladder state (the
  player knows the draws). Ladder/Story/Daily bouts: redo opens a detached copy; the run never changes.
- Open issues: none from judges beyond "pays nothing" → enforce in one place (the earn-rule gate reads `practice`).
- Size 8 → ~0.25 h. **Depends F1** (the unified take-over is the same code). Files: `app/result/match-result.tsx`,
  `app/learn/sensei-review-ui.tsx`, `app/replay/replay-page.tsx`, `app/mat/engine-session.ts` (a `cutAt(n, seat)` helper).

**3. Hit Your Numbers** (rank 3; M) — *house rule "Quota" in Play step 3, and a Job Board contract kind.*
- Build: F2 first (Perks become canonical scoring rules). Quotas per quarter (2 rounds) as table data
  `houseRules: ["quota"]` with `content/scoring.json` quota tables; a quota meter on the mat HUD (phone strip + table);
  Perk offer between quarters is a **seeded choice in the engine** (a `pendingChoice` of kind `perk`, so replays record
  it and the mat's existing choice sheet shows it). Scoring never changes damage, so rules are untouched.
- Open issues (fit 6 / safety 5): Perks as React functions → F2; "missing quota" must not soft-lock → missing a quota
  ends the shift as a scored loss on the receipt, the bout itself still plays to K.O.; farming (Overhead "every swing
  files 1") → per-quarter cap in data; must be tested on the live mat (prototype was after-the-fact) → mat HUD + a
  seeded sim that every Perk set is reachable.
- Size 24 → ~0.8 h (F2 included separately). Depends F2, F5. **Mat hotspot** (HUD).

**4. Pay Grades** (rank 4; S) — *Personnel File "Pay grade" row; "Ask for a raise" starts the next grade's bout.*
- Build: `content/pay-grades.json`: ten grades, each one burden expressed only as existing table data (difficulty,
  `positions` HP/maxHP deltas, house rule ids `durability`, `market-scramble`, Tempo/Locations toggles). The app reads
  the list; the engine sees an ordinary setup. Highest grade cleared stored per fighter in the Personnel record
  (migrated save field). Gold Stars / Fighter Commendations off in grade bouts (or allowed and stamped) — decide once.
- Open issues: "mostly HP padding" was fixed with two house rules; add more variety in data (Locations on, opponent
  draws first, Market Scramble). Overlap with fighter Belts/exams (progression study #99) → Pay Grades is the
  **post-Gold-Seal** track only, so it never competes with early progression.
- Size 10 → ~0.35 h. Depends F1 (auto allowed), F5. Files: `app/career/personnel-page.tsx`, `app/career/personnel.ts`, new content.

**5 + 8. Temp Agency + Exit Interview, merged as "Former Employees"** (ranks 5 and 7; L → M local-first)
- Why merge: Exit Interview has the weakest one-engine fit (it composes a card by moving a rule onto another type) and
  an exploit surface. A lost run's **fighter + final deck as a ghost** gives the same "my old deck lives on" feeling
  with zero new card rules, and it is exactly the Temp Agency data shape (F4).
- Single player, so make it feel alive in three layers:
  1. **Your own former employees**: every finished or lost Ladder run files a ghost locally (cap 20, oldest out); later
     runs may staff a floor with one ("Your old Floor 4 self is back"). Beating it closes its file.
  2. **Seeded staff ghosts**: an authored roster in `content/temp-agency.json` (department NPC handles from the world
     cast and `content/agent-names.json`, decks generated by seeded bot runs at build time, as the prototype did), so
     floors are staffed before any other player exists.
  3. **Real players later**: cloud table (below), mixed in only once it has rows.
- Cloud (Wave 3): `public.ladder_ghosts (id uuid pk, user_id uuid references auth.users on delete cascade, floor
  smallint check 1-7, fighter text check catalog pattern, deck text[] check array_length ≤ 40 and every id ~ catalog
  pattern, run_seed bigint, created_at)`; RLS forced, revoke all, `grant select, insert` to authenticated; insert policy
  `user_id = auth.uid()`; select policy for authenticated; a per-user cap trigger (≤ 50 rows); owner SQL snippet added
  to `docs/supabase-setup.md` as "Migration 3: community" with explicit GRANTs (decision on task 96).
  **Server-side deck validation**: the check constraints cover shape; legality is re-validated client-side by F4 on
  download and invalid ghosts are dropped (the engine never trusts a ghost). **Nameplate moderation**: the nameplate is
  the `agent_profiles` handle (already word-list checked in SQL), never free text; a Report button hides it locally
  and an owner SQL view lists reported ghosts. "Beating a ghost sends a note": fixed templates only, its own table
  later, or skipped.
- Size local 20 → ~0.7 h; cloud + moderation 16 → ~0.5 h. Depends F1, F4; **after** the Ladder balance tweak and the
  Ladder/Story overlap decision (all touch Ladder files).

**6. Escalate to HR** (rank 6; M) — *house rule for Fight a Friend (pass-and-play / postcards), and a Ladder boss option.*
- Judges' issue: "needs PvP to mean anything; against a bot an HP rule decides." Fixes: (a) it is offered first where
  two people play (friend duels); (b) against a bot, the bot answers with **seeded rollouts of the real engine from the
  current state** (the Story odds worker, `app/story/story-odds.worker.ts`, already does this) so the answer reads the match,
  not HP. Engine vocabulary: generic actions `escalate` / `accept-escalation` / `settle` behind a table option
  `stakes: { doubling: true }` so saves and replays record them; payout only on the result receipt.
- Single player: in the Ladder, escalating a boss doubles its floor reward or ends the floor early at the old stake:
  a readable risk/reward that fits "Capybara Go easy" only if the default reward is unchanged. Merit stakes are capped.
- Size 18 → ~0.6 h. Depends F1, F5. **Mat hotspot** (an action on the mat) and engine actions.

**7. Lost & Found** (rank 8; S) — *Home daily slot next to the Daily Bout.*
- Build: one seeded pack per day from the **real pack opener** (prototype faked it) "found" in a named coworker's
  locker (world NPC); shown face up, shuffled, one blind pick. Judges' issue: per-player seed so the tray is not one
  answer key → seed = day + a per-install/per-account salt. Currency: **no new currency**; the claim costs Ticket Stubs
  (existing) or is free once a day after any filed match. Cloud later: a `pack_pulls` view of real players' pulls
  (same RLS pattern), only shown when rows exist.
- Size 8 → ~0.25 h local; cloud +8 → ~0.25 h. Depends nothing heavy; touches Home (coordinate with Home budget M9).

**9. Office Pool** (rank 9; S) — *Bulletin weekly bracket.*
- Build: week-seeded eight-fighter bracket; every bout an engine match watched through the shared bout reel (F1); the
  final gets the K.O. poster. Pay: a small cosmetic or Merit for a perfect/near-perfect bracket via F5. It is against
  the engine, so it works with one player unchanged; "the floor's leaderboard" becomes seeded staff picks (same NPCs as
  Lost & Found) until the cloud has rows.
- Size 12 → ~0.4 h. Depends F1, F5. Files: `app/bulletin*.tsx`.

**10. Department Rivalry** (rank 10; M) — *Bulletin season meter (two weeks).*
- Build: pick a side; contribution = K.O.s filed (judges' cap: **count K.O.s, not damage**, max N per day, via F2 rule
  so farming is bounded); winning side gets an ID-card stamp (cosmetic only). Single player: the rival department's
  total is a **seeded pace curve** scaled to the player's own week, staffed by named NPCs who "file" K.O.s in the
  Bulletin feed, so it reads as a race, not a solo bar. Cloud later: `rivalry_contributions (user_id, season, side,
  kos)` with a security-definer increment function that enforces the daily cap; select aggregate view only.
- Size local 8 → ~0.25 h; cloud +8 → ~0.25 h. Depends F2, F5. Lowest value; build last.

### Waves (chosen so parallel PRs do not share hot files)

Hot files: `quick-duel-table.tsx` / `phone-mat.tsx` (mat), `match-result.tsx` (receipt), `content/packs.json`
(earn rules), Ladder files, Home, Bulletin.

| Wave | In parallel (disjoint files) | Serialized because |
|---|---|---|
| **0** | F1 unified auto-play runtime; F2 scoring; F3 draft; F4 ghosts (engine-only, separate new files); F5 earn rules; CS-1 Combo Deck retire (mat + core) | CS-1 must land before any mat idea; F1 before anything that auto-plays |
| **1** | Redo the Meeting (result/sensei/replay); Pay Grades (Personnel); Lost & Found (Home); Hiring Round (new page + Play format list) | Hiring Round and Redo both add a receipt line to `match-result.tsx`: land Redo first |
| **2** | Hit Your Numbers (mat HUD + Job Board quota kind); Office Pool (Bulletin); Former Employees local (Ladder) | Hit Your Numbers owns the mat this wave; Former Employees waits for Ladder rebalance + LP-1 |
| **3** | Escalate to HR (engine actions + mat + friend duels); Department Rivalry (Bulletin, after Office Pool); one cloud PR "Migration 3: community" (ghosts, pulls, rivalry) with the owner SQL | Escalate needs the mat after Hit Your Numbers; Rivalry after Office Pool in the Bulletin |

"Amazing the first go" checklist for every idea PR: seeded engine sim proving rewards and balance; real shared mat (no
bot-only prototype paths shipped); both themes designed together; 360/390/820/1360; keyboard + focus return; reduced
motion; 44px targets; no accidental green; `npm run build`, `npm test`, `npm run budget`; save migration test showing
nothing is lost; the ideas-lab prototype deleted once its idea ships (repo cleanup).

### Totals

- Long pages: ~39 agent-h → ~1.3 h real.
- Combo Deck retire: ~6 → ~0.2 h.
- Foundations F2-F5: ~24 → ~0.8 h (F1 costed by its own study).
- Ten ideas local-first: Hiring 28, Redo 8, Numbers 24, Pay Grades 10, Former Employees 20, Escalate 18, Lost & Found 8,
  Office Pool 12, Rivalry 8 = ~136 → ~4.5 h real. Cloud layer (ghosts, pulls, rivalry, moderation): ~32 → ~1 h.
- Grand total ≈ 237 agent-h → ≈ 8 h real wall-clock, plus the owner running one SQL migration.

### Risks

- Mode sprawl: mitigated by attaching nine of ten to existing surfaces; Hiring Round is a Play format, not a tile.
- Ladder congestion: rebalance, overlap study, LP-1 and Former Employees all touch Ladder files: one owner per wave.
- Earn-rule inflation: every new pay path goes through F5 and a seeded Merit-per-minute check against Ladder/Story.
- Redo exploits: `practice: true` gate in one place; covered by a test that a redo never changes Merit, stamps or runs.
- Cloud with one player: every social idea must look alive with zero rows (own ghosts, seeded NPCs, pace curves);
  cloud rows are additive, never required.
- One-engine drift: Perks, Pay Grades, quotas and stakes are JSON + generic resolvers; no card IDs/names in code; the
  ideas-lab's React-function Perks must not be copied into the app.
