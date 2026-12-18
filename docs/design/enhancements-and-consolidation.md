# Enhancements and consolidation (December 2026 push, Phase 3)

The owner asked: "look for new features worth adding and for modes or systems that overlap and could merge. Write a short proposal doc listing each idea with effort and payoff. Build the clear wins; leave the big ones as proposals for me."

This doc lists each idea with **effort**, **payoff** and **risk** (S/M/L), plus a recommendation. The ten ideas from December 12 already shipped (decisions 411 to 429: Hiring Round, Redo the Meeting, Quota, Office Pool, Escalate, Lost and Found, Former Employees, Rivalry, Pay Grades). They are not repeated here.

The screens lane writes the plain-English explainers for Office Memos, Memo of the Day, the mode count, the weekend Daily Bout and Night Shift, the Rivalry stamp and the Ladder phone pass. This doc links to those topics and does not explain them again.

Missing and half-built features are listed in `docs/qa/missing-functionality-2026-12.md`.

## How to read the table

- **Effort.** S is under a day in one PR. M is a few days or several PRs. L is a lane of its own.
- **Payoff.** This is what the player notices: less to learn, fewer screens, or a new reason to play.
- **Risk.** This covers breaking saves, tests, budgets or another lane's rebuild. Saves can break (owner rule), so risk here is mostly about collisions and balance.
- **Owner.** Where another lane is rebuilding the area, the idea goes to that lane and this lane does not build it.

## 1. Mode overlap: 13 top-level modes

`content/modes.json` has 15 entries. Thirteen are top level; Job Board and Quarterly Review sit `within: "today"`. Grouped by what the player is actually doing:

| Player intent | Modes today |
|---|---|
| Fight one bout | Quick Duel, Fight a Friend, Boss Blitz (a Quick Duel format) |
| Play a long campaign | Story Mode, Corporate Ladder |
| Come back daily | Today (Daily Bout, Job Board, Quarterly Review, Night Shift, Memo of the Day) |
| Learn | The Fundamentals, Kata Problems, plus the reference pages Quick Start, Full Rules, Field Manual and Backstory |
| Own and build | Card Library, Collection, Personnel Files, Card Forge |
| Look back | Instant Replay |

| # | Idea | Effort | Payoff | Risk | Recommendation |
|---|---|---|---|---|---|
| M1 | **Fold Fight a Friend into Quick Duel's opponent step.** Add "a friend (pass and play / by link)" next to the computer. Postcards keep `#duel` as their address. | M | M: one less Play drawer entry (4 → 3); "who do I fight" becomes one question | M: `app/play/play-setup.tsx` is behaviour-sensitive (AGENTS.md); the shell and routing lane owns the drawers | **Propose.** Do it after the shell/routing lane lands, as a presentation change over the existing launchers. |
| M2 | **Merge Kata Problems into The Fundamentals as a "Practice" shelf.** Both are seeded puzzles on the real engine in the Learn drawer. The Learn hub already links each exam to its practice Kata (`practiceFor`). | M | M: 13 → 12 modes, which answers the owner's "12 or 13?" question; Learn has one path | M: the Kata rewards track and Wardrobe unlocks read `kata` progress. Keep the records and only move the page. | **Propose.** This is the cleanest way to reach 12 modes without hiding a feature. |
| M3 | **Fold Instant Replay into Collection → Record.** Replays are "your recent matches"; Record is "your filed matches". | S-M | S: one less Collect entry | S: the `#replay` and `#replay/<code>` share links must keep working | **Propose.** Lower value than M1 and M2. Shared replay links stay first-class. |
| M4 | **Personnel Files becomes the Card Library's "Fighters" view.** Both browse the same 41 fighter cards; Personnel adds record, seals and favourites. | M | S-M | M: Personnel belongs to the Story owner in `site-navigation.ts` (`owner: "story"`), and the Story lane is rebuilding | **Defer** until Story V3 settles where fighter testimony lives. |
| M5 | **Quarterly Review and Boss Blitz share one boss pipeline.** Both are "a boss you coach or fight": the Quarterly Review is the week's boss on Today, and Blitz is a Boss ladder. | L | M | H: the Bosses V3 lane owns both | **Hand to the Bosses V3 lane.** It is listed here so the rebuild considers one encounter runner and two entry points. |
| M6 | **Retire nothing else.** Story, Ladder, Today, Card Library, Collection and Forge each have a distinct job (ChatGPT handoff: "Keep distinct destinations"). | | | | **Keep.** |

Net result if M1 and M2 ship: **11 top-level modes** and Play drawer 3 / Today 1 / Collect 4 / Learn 3. The owner's "12 or 13" question goes away, because the number drops on its own merits.

## 2. Duplicate systems and currencies

Wallet currencies (`content/packs.json` `earnRules.currencies`): Merit, Booster Ticket, Ticket Stub (3 stubs = 1 ticket), Foil Sheet. Gold Stars (with Story shards) sit beside them. Each mode also has its own in-run money: Petty Cash on the Ladder, Receipts in Story.

| # | Idea | Effort | Payoff | Risk | Recommendation |
|---|---|---|---|---|---|
| C1 | **One in-run money name: Petty Cash.** The owner wants "Petty Cash, game-wide". Story's in-run shop currency is still called Receipts (12 `.tsx` files say "Receipts"). | S (copy) to M (ids) | M: one word to learn for "money you spend inside a run" | M: the Story lane is rebuilding Story from scratch | **Hand to the Story lane** as a requirement: Story V3 uses Petty Cash for in-run spending. This lane does not touch Story. |
| C2 | **Show Ticket Stubs as fractions of a Booster Ticket.** The wallet reads "1 Ticket, ⅔ toward the next" instead of a separate currency. Stubs stay in the data: `exchangeRate` 3 already auto-exchanges (`engine/economy/career-schema.mjs:187`). | S | M: one fewer currency to explain | S: presentation only | **Hand to the economy lane.** It owns the wallet and the Job Board, which pays stubs. It is a clear win, but it would collide with that lane's fee and bonus work. |
| C3 | **Gold Star shards → partial Gold Stars.** Same pattern as C2 for Story's lost-run shards (`shardsPerStar` 3). | S | S | S | **With C2**, in the economy or Story lane. |
| C4 | **Keep Merit as the single career XP.** Clearance weights, the Timesheet and PTO are three modifiers on one number. The economy lane is rethinking the Auto cuts, so this only notes that the player should see one "Merit counted" line per receipt. | | | | **Note for the economy lane.** |

## 3. Redundant screens

| # | Idea | Effort | Payoff | Risk | Recommendation |
|---|---|---|---|---|---|
| R1 | **One reading room: Quick Start, Full Rules and Field Manual become tabs of one Rulebook page.** They are three reference pages in the Learn drawer (`site-navigation.ts:80-82`). Search already spans all three. | M | M: Learn drawer 6 → 4 entries; one "look it up" place | M: the phone budget already flags Quick Start (Setup 5.68 screens, over the hard cap), and the mobile lane is restructuring it | **Propose**, after the mobile lane's Quick Start fix. Keep each address as a tab address. |
| R2 | **Backstory moves into Story Mode as its prologue page.** It is lore and lives in the Learn drawer. | S | S | M: Story lane | **Hand to the Story lane.** |
| R3 | **Desk "Today" drawer has one entry** (decision 421). The drawer could be the Today page itself. | S | S | Shell lane | **Hand to the shell/routing lane.** |

## 4. Reward and progress tracks that could unify

Tracks a player can fill today: Clearance Level (`levelTrack`), booster Series completion, Wardrobe unlocks, Kata rewards, Fundamentals exam seals, Personnel seals, the Job Board punch card, Pay Grades, the Story arc's Gold Stars, the Ladder's best floor and the Rivalry stamp.

| # | Idea | Effort | Payoff | Risk | Recommendation |
|---|---|---|---|---|---|
| P1 | **A single "Commendations" ledger.** It is one list of every track, each with "x of y" and the next reward, read from the existing stores (`app/collection/series-progress.ts`, `app/learn/kata-progress.ts`, `app/learn/fundamentals-progress.ts`, `app/today/job-progress.ts`, …). It is read-only and pays nothing, so the one reward door is untouched. | M | M-L: "what can I work toward?" gets one answer; similar games put this on the profile | S-M: one more page in the Collect drawer; it must not add a second reward path | **Propose.** Best done after the economy lane settles Gold Stars and the Job Board, so the numbers it shows are final. `app/ui/progress-tracker.ts` (a built, unused tracker shape) is the natural reader. |
| P2 | **Wardrobe unlock hints link to where you earn them.** A locked item says "Solve 6 Kata", but it is not a link. | S | S-M: one tap from goal to activity | S | **Clear win, for the mobile lane** (or this lane after it merges). See "Built in this lane" below. |
| P3 | **Gold Stars per fighter** (owner decision) make Personnel Files the natural home for the per-fighter track. | | | | **Note for the economy lane's Gold Star redesign.** |

## 5. New features similar games use that fit Paper-Fu

Each fits the existing engine and the one reward door. None adds a currency.

| # | Idea | Comparable | Effort | Payoff | Risk | Recommendation |
|---|---|---|---|---|---|---|
| N1 | **Match history stats per fighter.** Win rate, average turns and favourite finisher, read from filed matches. | Most digital card games' profile stats | S-M | M | S: read-only | **Propose**, as part of P1 or Personnel. |
| N2 | **Deck presets per fighter.** Save two or three named loadouts for Quick Duel. | Deck slots in most CCGs | M | M | M: `play-setup.tsx` is behaviour-sensitive | **Propose.** |
| N3 | **Community ghosts on the Ladder.** The client is already built (lane 39, `app/platform/cloud-community.ts`) but never called. See the missing-functionality inventory, item MF-03. | Asynchronous PvP "ghost" decks | M | L: real players' decks on your floors | M: network writes; needs the security lane's review | **Finish in its own lane**, after Phase 4 security. Owner question below. |
| N4 | **Daily Climb.** A seeded Ladder route shared by everyone for a day, with "compare with yesterday". Copy exists (`content/daily-climb.json`) and nothing reads it. | Slay the Spire's Daily Climb | M | M | M: overlaps the Daily Bout redesign and the Ladder dice lane | **Propose after** the Daily Bout redesign and Ladder dice land. Otherwise retire the copy file. |
| N5 | **"Why did I lose?" receipt line.** One sentence after a loss naming the biggest swing (most damage taken in one turn, or a block you could have played). The engine already has `why-not` chips (`content/why-chips.json`). | Post-match tips in digital CCGs | M | M | S | **Propose.** |
| N6 | **Seasonal booster series rotation on Home.** | Rotating featured sets | L | M | Art needs (ChatGPT) | **Defer.** |
| N7 | **Achievements as Wardrobe titles.** Many already exist (Problem Solver, Odd Jobs, …). P1 surfaces them, so no new system is needed. | | | | | **Covered by P1.** |

## Built in this lane

- **Removals from the missing-functionality inventory.** The Office Pool's dead Bulletin notice, the Forge's retired offer sheet and its copy, a dead Wardrobe selector, and stale comment paths (MF-01, MF-02, MF-18, MF-19).
- **An orphan guard.** `tests/shell/app-module-reach.test.mjs` fails when any app/ or src/ module becomes unreachable from an entry page, so the next half-built feature is caught the day it is orphaned. Deliberately parked files are named in its DORMANT list with their inventory rows.

**Not built**, even though it is small:

- **P2 (Wardrobe hints as links).** It changes the Collection screen that the mobile lane is reworking at phone size, so building it now would collide with that lane. Hand it to the mobile lane, or build it after that lane merges.
- **C2 (stubs as fractions).** It sits in the economy lane's wallet.

Everything else above is a proposal for the owner or a hand-off to the owning lane.

## Decided (lead, Dec 18; owner may veto)

1. **Modes 13 → 11: approved and built.** M1 (Fight a Friend becomes an opponent choice in Quick Duel, at `#play/friend`) and M2 (Kata Problems becomes The Fundamentals' practice shelf, at `#fundamentals/practice`) are built. Each keeps its own Clearance Level through `within`. Old addresses (`#duel`, `#kata`) redirect quietly, as Case Files did. The count is agreed with the Screens lane's explainer.
2. **Community ghosts (N3 / MF-03): stay dormant.** Revisit in the production week, after the security scan. Do not delete them.
3. **Daily Climb (N4 / MF-10):** decide after the Daily Bout lane ships. Leave the copy file alone.

Decision rows: `docs/decisions/missing-functionality.md`.
