# Case study: the Job Board, with Dispatch removed

Read-only study of `origin/main` at 82be3f5f (decision 325), plus `ideas-10`, `ladder-design` and `mobile-audit`. Nothing was committed.

Owner question (Dec 12): "I'm thinking we should get rid of the dispatch a team due to other functionality. Can you open a case study on the job board and a best way to do it all?"

Short answer: yes, remove Dispatch. Everything it offers already exists elsewhere, in one shared form. It is also the only way to earn Merit without playing that sits outside both the Timesheet and the Clearance weights. Keep the Job Board, and make it the game's hand-played daily: three short story jobs a day, one per tier, that feed Personnel and the level curve, plus the place where the Story's world changes keep posting work after the story ends.

---

## 1. What the Job Board is today

| Piece | Where | What it does |
|---|---|---|
| Board | `app/today/job-board.ts` (121 lines), `content/job-board.json` | 51 contracts (21 Routine, 19 Standard, 11 Hazardous). One is gated on a Story World Change (`requires.worldFlag`). Each local day posts 3–5 from a seeded shuffle, the same for everyone. All are posted before any repeats, and none is posted two days running. |
| Contract | `contractSetup()` | A Quick Duel: your fighter against `opponent`, posted by `client`. Tier sets the bot difficulty (student / certified / master). The `twist` is an engine position (HP, Focus, Equipment) only, so it fits the one-engine rule. |
| Page | `app/today/job-board-page.tsx` (127), `job-board.css` (67) | Hero, a "Taking jobs as" picker, one paper card per contract (brief, target, terms, fee, Take the job), the Dispatch drawer, and Contract records (punch card, ledger). |
| Settlement | `app/today/job-settle.ts`, `app/today/job-verdict.tsx`, `app/result/match-kind-filers.ts` | A win files a completion and pays the tier fee once per contract per day (receipt `contract:<day>:<id>`): 40 / 70 / 110 Merit, plus a Stub on Hazardous. The bout also pays as a normal match. Ten wins fill a punch card (currently 5 Booster Tickets, a placeholder). There are two settle paths (the mat filer and the verdict's own fallback). |
| Progress | `app/today/job-progress.ts`, save key `paper-fu-job-board-v1` (record `version: 2`) | Completions (day, contract, client, fighters, `dispatched?`), plus `dispatches[]` stored alongside them. The tallies drive the punch card, the ledger (10 contracts gives the title Odd Jobs; 50 gives The Fixer title and card back, `app/collection/cosmetics.ts`), client trust (3 jobs for a client open their confidential Personnel record) and Personnel's "Jobs done". |
| Unlock / nav | `content/packs.json` levelTrack (Clearance Level 8), `content/modes.json`, `site-navigation.ts` Today hub, `today-checklist.tsx`, `mobile-dojo-home.tsx`, Play's "Or jump to" row | |

Usage flow: Today hub or Home checklist → `#jobs` → pick a fighter → Take the job → the mat (Quick Duel; `OFFERS_AUTO`, so the player can hand the seat to Auto, watch and take over) → result screen with the client's verdict and one folded receipt (decision 306) → back to the board.

## 2. How "Dispatch a team" works (decisions 162 and 164)

`app/today/job-dispatch.ts` (130) and `app/today/job-dispatch-panel.tsx` (115):

1. On any contract not yet done today, "Send a crew instead" lets you pick 1–3 owned fighters (not the client or the opponent).
2. One fighter plays a Quick Duel. Three play a Tag Team against the opponent plus two seeded fighters. With two, the client joins as the third.
3. Field kit: one seeded loaner pack (a Second Printing series, `job-cards.ts KIT_SERIES`). Each crew member brings 3 of its cards into the deck for this job only.
4. Synergy from the Personnel ties: each ally or mentor pair gives +1 starting Focus (up to +3); each rival pair costs −2 starting HP. This is a rule computed in the app.
5. The bout is played out at once in the browser, in its own loop: `new EngineSession({humanSeats: []})` with a copied `seatPolicy`, and `stepBots(200)` up to 3,000 times. The crew plays at Master; the other side plays at the tier's difficulty.
6. The fighters are "away" for 15 / 30 / 60 minutes. Play and the board hide them (`playtest.tsx` 164–196, 274, 346), and the Today checklist counts crews out or back.
7. "Read the report" pays half the fee's Merit and Stubs and no tickets (`dispatchShare: 0.5`). It also punches the punch card and counts toward the ledger, client trust and Personnel. It files no match receipt.

### What it duplicates

| Need Dispatch meets | Already served by | Notes |
|---|---|---|
| "I'm busy, let the computer fight this contract" | **Mat Auto on the contract bout itself** (`OFFERS_AUTO`, the decision 91/98 pop-up, watch / take over / skip) | The contract bout already offers Auto. Dispatch is a second, worse Auto for the same fight: it can't be watched or taken over, and has no reel. |
| "Send fighters off and come back to a report" | **Offline sparring** ("Before you go" → "While you were out", `app/career/away-sim.ts`, Timesheet source `offline`) | The same fantasy, and this one is wired into the Timesheet and the Clearance weights. |
| Merit from auto-played bouts | **Ladder auto-battle and auto-continue** (Timesheet `ladder-auto`, `auto-continue`) and **Story Auto** (exempt by design, finite) | Each of these is metered on purpose. |
| Idle income | **Paid Time Off** (10 Merit an hour, bank 720) | |
| A team fight | Tag Team, Case Files, Boss Blitz | |

### Problems with Dispatch beyond the duplication

1. **It leaks Merit into the level.** `applyJobBoard()` (`engine/economy/collection.mjs` 1091) files the fee through `grantOnce` with no `counted` field, so `tally()` counts it at full weight toward Clearance. It is also never charged to the Timesheet. A dispatched Hazardous contract moves the level by 55 Merit with zero decisions. That is more than a watched Auto bout, and against decision 268 ("playing yourself drives the level"). The same leak applies to the fee on a contract fought entirely on mat Auto: the bout is scaled by `autoPlay`, but the fee is not.
2. **It is a bespoke auto runner.** It has its own loop and its own copy of `seatPolicy`, which is pasted three times (`job-dispatch-panel.tsx`, `away-sim.ts`, `ladder-bout.ts`). It also has its own FNV `seedOf`/`rngFor` (copied in `job-board.ts` and `job-dispatch.ts`). It runs on the main thread, where sparring uses a worker. This works against the owner's ask that "all auto play [runs] from the same code".
3. **Rules live in the app.** Synergy and field kits are game rules computed outside `engine/` and canonical JSON (AGENTS.md one-engine rule). Kits are the only place loaner cards exist.
4. **Collateral complexity.** The "away" lockout leaks into Play (`playtest.tsx`, a behavior-sensitive file), the Today checklist and the save record. `dispatchMinutes` and `dispatchShare` sit in two content files and a schema, and the edition policy has a `dispatch` table. Six tests cover it.
5. **UX cost.** The mobile audit (`mobile-audit` ladder-2) measured the Job Board at 3.4–4.8 phone screens. Each card carries the crew drawer, and the 10 px drawer labels were flagged.

Footprint to delete: about 245 TS/TSX lines, about 20 CSS rules, `KIT_SERIES` in `job-cards.ts`, roughly 6 tests (about 60 lines), 2 content keys plus a schema key, the edition-policy entry, and the dispatch branches in `playtest.tsx`, `today-checklist.tsx`, `job-progress.ts`, `job-settle.ts`, `job-board.ts`, `career.ts` and `collection.mjs`.

## 3. What players value in dailies and contracts

| Game | System | What players value | What they resent | Lesson for Paper-Fu |
|---|---|---|---|---|
| Hearthstone | Daily and weekly quests feeding a reward track | Quests modify play you'd do anyway ("win 3 as X"). You can hold several unfinished quests. One reroll a day. | Being forced into a class or mode they dislike. Losing a quest to a missed day before holding existed. | **Carry unfinished work a few days. Give one reroll.** |
| Marvel Snap | Daily missions plus a season track; works vs bots too | Missions are short and finish within normal sessions, and unclaimed missions bank. | Missions that demand odd play patterns. | **Keep jobs short (3–5 min).** Banking removes the fear of missing out. |
| Genshin Impact | 4 Daily Commissions (small world stories) + a completion bonus; **Expeditions** (send characters away for hours) | Tiny stories with known characters; the "all 4 done" bonus. | Commission chores and repeats; Expeditions are seen as a pure idle chore with no gameplay (Star Rail's Assignments, the same) | **A full-board bonus.** Stories with the cast work. **A timed send-away dispatch is the least-loved part of the genre**, and Paper-Fu already has a better one (sparring). |
| Capybara Go | Auto-battle core, idle patrol income, daily tasks with activity points | Fast sessions, one place for idle income. | Several overlapping idle timers. | **One idle system, not three.** |
| Slay the Spire | Daily Climb: one seeded run a day with modifiers, leaderboard | A different puzzle each day; same seed for everyone; modifiers make it feel new. | Nothing much; it's optional. | Paper-Fu's **Daily Bout** already fills this role. The Job Board should not compete with it. Its variety comes from twists and clauses. |

The pattern across all five: dailies keep players when they are **short, varied, done by actually playing, forgiving of missed days, and pay a small bonus for clearing the set**. Timed "send them away" dispatches are the part players value least, and they only make sense when a game has no other idle loop.

## 4. Recommendation: the Job Board v2

### 4.1 Its place in the mode map

| Mode | Cadence | Player fantasy | Distinct from the Job Board because |
|---|---|---|---|
| Daily Bout | 1 a day, same for all | A puzzle-like fixed fight, a streak | One fixed fight with fixed fighters; competitive |
| **Job Board** | **3 a day, banked 3 days** | **Short cast stories, your fighter, choose difficulty** | — |
| Quarterly Review | Weekly | Coach against the boss | Boss, damage milestones |
| Story Mode | Finite | The narrative | Finite; Job Board is the epilogue drip |
| Corporate Ladder | Sessions | Roguelite climb, the Merit engine | Run-based, metered Auto |
| Offline sparring / PTO | While away | Idle income | The **only** idle loop |

Story overlap: contracts are micro-stories with the same cast. Make that the feature rather than a collision. Story Mode is finite, and the Job Board is where its **World Changes keep posting work** after a chapter ends (the `requires.worldFlag` hook already exists, with one contract today). Story owns arcs; the Job Board owns one-off errands. A contract never advances a Story arc. It can only follow from one.

### 4.2 Changes

**Phase 1: remove Dispatch and close the leak (do first).**
1. Delete Dispatch: `job-dispatch.ts`, `job-dispatch-panel.tsx`, `KIT_SERIES`, the CSS, `dispatchMinutes`, `dispatchShare` (plus the schema), the edition-policy `dispatch` table and its tests. Remove `awayFighters` from Play and the crews row from the Today checklist. Update the hero copy: "Busy? Hand the bout to Auto on the mat."
2. **The fee follows the bout's control.** The contract fee becomes one more line on the bout's own match payroll (decision 306 already folds it into one receipt), so the existing generic `autoPlay` share and `clearance` weights apply to it. No new rule is needed. Tickets and Stubs follow `ticketsNeedSelfShare`. The receipt id stays `contract:<day>:<id>` for idempotency.
3. Clean code while there: one settle path (drop the `job-verdict.tsx` fallback, so the mat filer is the single source), one seeded-RNG helper (`seedOf`/`rngFor` into `engine/rng.mjs` or a shared app util), and one "local day" function shared with the Daily Bout. The Job Board uses the local day and the Daily Bout uses the UTC day, so "today" changes at different times; pick one and document it.

**Phase 2: a better board.**
4. **A fixed shape:** 3 contracts a day, one per tier (Routine, Standard, Hazardous), plus any world-change contracts. That replaces the random 3–5 and makes difficulty a visible choice. With 51 contracts the cycle is about 17 days; add contracts over time as data.
5. **In-tray (banking):** unfinished contracts stay for 2 more days, labelled "Posted Tue". The fee is still once per contract per posted day, so the existing receipt keys already prevent double pay. A fourth day drops the oldest.
6. **One reroll a day:** swap one open contract for the next unposted one in the same tier. Store it in progress (`rerolls: {day: contractId}`), so the board stays seeded.
7. **Full-board bonus:** clearing all three of a day's contracts pays a small bonus from `earnRules.jobBoard.fullBoard`, in place of the Dispatch economy, as one data entry. The punch card and the ledger stay. Ask the owner to pick the punch card prize (5 Booster Tickets is still a placeholder; a Foil Sheet or Gold Stars fit decision 162's "not tickets").
8. **Compact rows on phones** (the mobile-audit fix): title, client face, tier, fee and Take. A row expands for the brief and the terms. Target 1.5 screens. Check light and dark, 375 / 768 / 1360 px.

**Phase 3: depth, after the shared vocabulary exists.**
9. **Bonus clauses:** an optional second objective per contract ("win with 10+ HP", "within 6 rounds", "without buying from the Market"), declared in JSON and judged by one generic engine evaluator over the match event log. *Hit Your Numbers* (ideas-10, rank 3) needs the same canonical scoring vocabulary, so build it once.
10. **Story epilogue contracts:** each Story chapter can post a follow-up contract through `requires.worldFlag`. This needs code hooks only; the briefs are written one at a time by the owner, ChatGPT or Tommy, never in bulk.
11. *Optional (owner's call):* one **Today desk** page that pins the Daily Bout on top, today's contracts below and the Quarterly Review's weekly line, so the Today hub becomes one page instead of three.

Not salvaged: field kits and crew synergy. If the owner misses the "client fights beside you" flavor, a contract can declare `format: "tag-team"` with `partner: <client>` in JSON. That uses existing Tag Team setup and no new rule.

### 4.3 Save migration (nothing lost)

The record `paper-fu-job-board-v1` goes from version 2 to version 3, in `parseJobProgress` plus a one-time boot step:

1. For each dispatch with `collected: false` and `won: true`, settle it once as before: half fee via `settleContract(..., dispatched=true)`, then file the completion. The receipt id makes this idempotent. In-flight crews (`readyAt` in the future) are settled immediately; their result was decided when they left.
2. Drop `dispatches[]`, so fighters come back at once.
3. Keep every completion, including `dispatched: true`, which stays readable as history. The ledger, client trust, punches and Personnel counts are unchanged. Old receipts in the career keep their `dispatched` line flag. Payroll rendering keeps reading it but no longer writes it.
4. Add a fixture test: a v2 save with one won uncollected, one in-flight and one collected dispatch migrates to v3 with the right Merit, completions and no `dispatches` key. Update `tests/fixtures/shipped-save-records.json` if needed.

## 5. Build plan and effort

Real wall-clock is about 1/30 of the old agent-hour estimates.

| Step | Old agent-hours | Real (÷30) |
|---|---|---|
| P1a Delete Dispatch (code, CSS, content, schema, Play, Today, tests, docs, decision row) | 5 h | ~10 min |
| P1b Save migration v3 + fixture tests | 3 h | ~6 min |
| P1c Fee as a match-payroll line under the autoPlay and clearance weights + economy tests + `progression-measure` re-run | 4 h | ~8 min |
| P1d Clean code: one settle path, shared seeded RNG, one day function | 3 h | ~6 min |
| **Phase 1 total** | **15 h** | **~30 min** |
| P2 Fixed 3-tier board, in-tray, reroll, full-board bonus, compact phone rows, both themes | 10 h | ~20 min |
| P3a Bonus-clause vocabulary + generic engine evaluator (shared with Hit Your Numbers) | 12 h | ~25 min |
| P3b Story epilogue hooks (code only) | 4 h | ~8 min |
| P3c Optional Today desk | 8 h | ~16 min |
| **All phases** | **~49 h** | **~1.6 h** |

Gate every phase on `npm run build`, `npm test`, the Second Printing fingerprint (no change expected), and a browser check of `#jobs`, Play, the Today checklist and the result screen at phone and desktop widths in light and dark.

## 6. Risks

- **Economy:** closing the fee leak and removing Dispatch lowers the Merit that counts toward Clearance for Auto-heavy play. Re-run `scripts/measure/progression-measure.mjs`, and check it against the Corporate Ladder balance study running in parallel and decision 268's curve.
- **Migration:** in-flight or uncollected wins must be paid exactly once. Rely on `grantOnce` receipt ids and test it.
- **`app/play/play-setup.tsx` is behavior-sensitive.** The change only removes the away filter, so the roster can only grow. Keep it a pure deletion.
- **Banking or reroll could break "everyone sees the same board".** This is acceptable because the base board stays seeded, and the owner is the only player.
- **Bonus clauses** must stay generic: no checks on card IDs or names, judged from engine events.

## 7. Dependencies

- **One auto runner** (the owner's parallel ask): deleting Dispatch removes one of the bespoke `stepBots` loops and one `seatPolicy` copy. Land Phase 1 first or inside that work. The remaining `seatPolicy` copies (`away-sim.ts`, `ladder-bout.ts`) are its targets.
- **Mobile audit** (`mobile-audit` branch, finding ladder-2 and the 12 px labels): Phase 2's compact rows implement it. Coordinate so it isn't fixed twice.
- **ideas-10 Hit Your Numbers:** it shares Phase 3a's scoring vocabulary.
- **Story / Ladder overlap research:** confirms the Job Board's role as the Story epilogue drip.
- **M12 First Printing retirement:** `KIT_SERIES` exists only for Dispatch, so it is deleted rather than ported.
- **Owner decisions needed:** the punch card prize; the full-board bonus size; whether to build the Today desk.
