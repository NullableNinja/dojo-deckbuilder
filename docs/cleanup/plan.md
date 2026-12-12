# The Great Cleanup: master plan

Lead plan, Dec 12. It combines five read-only studies in this folder: `autoplay.md`, `story-ladder-overlap.md`,
`job-board-case-study.md`, `pages-combo-ideas.md` and `clean-code-plan.md`. It also covers the owner's other Dec 12
requests that are running alongside. Time is given as **real wall-clock** (the team's old agent-hour estimates ÷ 30),
with the old agent-hours in brackets where they help.

---

## 1. The goal in three lines

1. **Clean game:** four clear jobs. Story is "live their story", the Corporate Ladder is "climb with your own fighter",
   Today holds about 10 minutes of daily work, and Learn is for getting better. All ten new ideas fit into those homes,
   with no new tiles.
2. **Clean code:** one engine, one auto-play runtime, one reward door and one storage door, with names by role and
   folders by feature. A ratchet stops the mess from coming back.
3. **Clean repo:** one repository under the original `dojo-deckbuilder` name, with no "v2" anywhere, no trash, and a
   drop-in content folder where new card and content files simply expand the game.

---

## 2. Decisions taken on the owner's behalf

These are defaults. Each can be reversed with one reply, and none of them deletes a save.

### 2.1 Long pages (the doc the owner could not open: `docs/mobile-audit/findings.md`, "Owner calls: long pages")

| # | Decision | Why |
|---|---|---|
| 1 | **Ladder run on a phone:** drop the hero and Timesheet while a run is active, fold the floor row into the status strip, and use the shared `RosterStrip` as the fighter picker | Each stop's choice lands on screen one, and the game keeps one roster component instead of four. |
| 2 | **Card Library:** 3 columns of compact tiles under 430 px. Tapping a tile opens the inspector. No list view. | Cards are visual, and a list view would be a second layout to maintain forever. |
| 3 | **Collection and Forge:** fold "Recently filed" and "Today's filing" behind one More row, show a mini card on Forge steps 1–3, and put the price in the Next row | Nothing is lost, and the dock drops from 115 px to about 64 px. |
| 4 | **Classic Story:** delete it rather than redesign it | The owner said "Retire the old story boards", and the Saga is the one Story. |
| 5 | **Rules:** one section per view with Next, and a one-line Quick Start hero on phones | Chapters run 5–11 screens against a 4-screen reading budget. The pager already exists. |
| 6 | **Tag Team and Boss Blitz setup:** picked-team slots first, the grid after search, and the top bar titled by format. This also fixes the wrong "Quick Duel" title. | It is small, and it fixes a bug. |
| 7 | **Tablet team rail:** opens a team sheet (`FileSheet`). The rail shows portraits and HP only. | Stacking the fighters covered the mat (it was tried and reverted), and a wider rail takes width from the mat. |
| 8 | **Task pages:** tabs and "Your record" disclosures. The Daily Bout part is done inside the Today merge. | Task pages have a 1.5-screen budget and measure 2.3–3.3 screens today. |

### 2.2 Combo station

- **Drop it.** Do not build a Second Printing version. No live table can open it. The approved combo redesign already
  says "the Combo station leaves the Ascend desk", and Second Printing Combos are learned at Belt drafts and paid for
  with Momentum, not at Ascend.
- **In the same change:**
  - the ∞ chip reads "Combos 1/2 · Momentum 50/100" and opens Known Combos;
  - Belt Check names the Combo draft as the promotion reward;
  - the engine's First Printing Combo Deck is deleted with sp-retire M13.

### 2.3 Corporate Ladder

- **The five questions are decided in the running Ladder session**, with its simulations and balance tuning. This plan
  only sets the guardrails it works inside:
  - The Ladder is **the game's repeatable Merit job.** Story is finite.
  - **Ladder Phase 2 Desk Items are dropped.** Desk Items belong to Story. **Pay Grades** take their place as the
    Ladder's difficulty layers.
  - **Ladder run rules and Standing Orders move into `engine/ladder/`** (one-engine rule). `ladder:measure` numbers must
    not change in that move.
  - The **Building Notice becomes the game-wide Memo of the Day.**
  - **Data tuning lands now. The measurement is repeated** after the auto-play runtime reaches the Ladder (wave 3),
    because the Ladder's auto-battle changes judgement then (see 2.4).

### 2.4 Auto play ("all auto play from the same code")

| Decision | Why |
|---|---|
| **Build one auto-play runtime** (`engine/bout/`: session, policy table, recorder, take-over and hand-back, one headless runner). Every mode moves onto it. | The hard part already exists (`EngineSession`). The copies around it are the mess: 6 policy wrappers, about 9 play-on loops and 4 receipt shapes. |
| **"Your agent" is the player's own Auto style everywhere.** Master's peek at the opponent's hand ends. | One judgement, and an honest one. Story's two Hand backs stop disagreeing. It is re-measured as a balance change. |
| **Take over wherever a bout auto-plays.** This includes the Ladder reel and the Quarterly Review (after a take-over, the week's score counts as played by hand and coaching ends at the cut). | The owner wants Take over to be a game-wide verb: learn it once, find it everywhere. |
| **Keep the Ladder's 0.6 auto-battle rate separate from the general 0.75 Auto rate,** both as data | Metered delegation is the Ladder's identity. The Ladder session may still merge them on its numbers. |
| **Retire Job Board Dispatch** | It is a second, worse Auto that can't be watched, it leaks Merit into the level, and offline sparring already covers sending fighters away. |

### 2.5 Job Board

- **Dispatch is removed.** The contract fee becomes a line on the bout's own receipt, so the existing Auto and Clearance
  weights apply to it. This closes the Merit leak against decision 268.
- **Board shape:**
  - 3 contracts a day, one per tier;
  - unfinished contracts stay for 2 more days;
  - one reroll a day;
  - a small full-board bonus, set by `progression-measure` at about one Routine fee.
- **Punch card prize: a Foil Sheet.** Gold Stars are reserved for Story, and tickets were the placeholder.
- **One "today" for every daily: the player's local day.** It is seeded by the date, so everyone on the same calendar
  date gets the same board.
- **Compact phone rows** (target 1.5 screens). This fixes the mobile-audit finding once.

### 2.6 Story vs Ladder (sharpen them, don't merge them)

- **Reserved words**, checked by `story:check` and `ladder:check`:
  - **Story only:** Desk Items, levels and perks, dice, World Changes, Gold Stars, Receipts.
  - **Ladder only:** Petty Cash, Standing Orders, Timesheet, forks, grudge matches, Pay Grades, Infirmary.
  - **Game-wide (shared on purpose):** Take over, Hand back, Spare Uniform, Merit, the result page, Watch speeds.
- **Story renames:** the Supply Closet becomes **Lost Property**, the shop becomes a board-themed stall (no vending
  machine), and rest stays "rest".
- **Classic Story wins** count as finishes (decision 301), with **no Gold Stars**. They are kept as "Filed before the
  Saga" receipts.
- **The Night Shift** moves to Today as the weekend Contract of the Day, so it is moved, not deleted.
- **The Daily Bout** becomes Today's **Contract of the Day**, and the streak is kept.
- **The Quarterly Review** is pinned to Today as the weekly contract.
- **Case Files** becomes the **Cases** tab of Boss Blitz.
- **Shared engine code:** one run layer in `engine/run/`, holding the event dealer, effects, seeds, consolation and the
  auto-policy runner. `engine/story/` keeps the board and dice. `engine/ladder/` keeps the path and Standing Orders.

### 2.7 Where the 10 ideas go (no new tiles)

| Idea | Home | Why |
|---|---|---|
| 1 Hiring Round | **Ladder: the "Temp contract" run start.** You draft a temp deck and the run ends at 3 hires or 2 warning slips. | A draft run is deck growth, which is the Ladder's job. A separate mode would repeat Hearthstone's Arena and Duels sprawl. |
| 2 Redo the Meeting | **Result page, Sensei's Review and Instant Replay.** Your redos are listed under Learn → Kata Problems. A redo is `practice`, pays nothing and never changes a run. | It is a learning verb, and it is the same code as Take over (`cutAt`). |
| 3 Hit Your Numbers | **"Quota" table option:** a Today contract kind, a rotating Contract of the Day format, and a Play house rule | A score attack is a daily-challenge shape. Perks become JSON scoring rules, never React functions. |
| 4 Office Pool | **Bulletin** on Home: a weekly bracket of engine bouts watched in the shared reel. Today links to it. | It is something to watch, not work. It works with one player. |
| 5 Escalate to HR | **House rule** in Fight a Friend and Quick Duel. Against the computer, the bot answers with seeded engine rollouts. | It needs two minds. The rollouts make the bot's answer read the match, not just the HP. |
| 6 Lost & Found | **Collection → Pack Counter**, one blind pick a day from the real pack opener, with a row on the Today checklist | It is a collection reward, and Home stays inside its page budget. |
| 7 + 8 Temp Agency + Exit Interview | Merged as **Former Employees: ghosts on Ladder floors.** They are your own lost runs plus a seeded staff roster. Real players come later through the cloud. | It gives the Ladder a memory without a plot, needs no new card rules, and feels alive with one player. |
| 9 Department Rivalry | **Bulletin season meter.** On your own, you race the bot departments' seeded pace. It counts K.O.s, not damage. Built last. | It has no audience yet, so it gets the lowest priority. |
| 10 Pay Grades | **The Ladder's difficulty layers, per fighter** (Ascension-style), available after the fighter's Gold Seal and stamped on the Personnel File | It replaces Ladder Desk Items and gives the endless mode its long tail. Story gets no difficulty ladder. |

### 2.8 Repo and code

- **Repo move (pending the owner's pick). Recommendation: overwrite the original `dojo-deckbuilder` repo in one go.**
  - Its `main` becomes today's cleaned `main`.
  - The old v1 history is kept as a tag, `archive/v1`, plus a downloadable git bundle.
  - This repo is then archived read-only.
  - Do not literally rebase thousands of merge commits over v1's unrelated history: that is slow and adds nothing.
  - A third repo works the same way, but it gives up the original URL and settings for no gain.
- **"Remove every v2 reference" covers:** the repo and package names, docs, routes, file and test names (`*-v2-*`,
  `wave3`–`wave6`, `m2a`, `v2-next`, `forge-v5`) and printing names in code.
  - Stored save keys are not renamed; they are mapped at the save boundary.
  - Player-facing card copy is not bulk-edited (Phase 1 rule).
- **Folder layout and renames by role** happen in the same window as the repo move. Every branch rebases once, not
  twice. Examples: `field-test*` → `ladder/`, `saga-*` → `story/`, `second-printing-game.mjs` → `engine/game.mjs`,
  `playtest.tsx` → `play-setup.tsx`.
- **The test list becomes a glob.** A dependency-free `scripts/check/code-health.mjs` with a shrinking baseline replaces any
  push for ESLint, which keeps the repo small and easy to fork.
- **Labs** (Design Lab, Ideas Lab) move to `app/labs/` and stay out of production. Each Ideas Lab prototype is deleted
  when its idea ships.

---

## 3. Target game map after the cleanup

```
Bottom bar:  Home · Story · ▶ PLAY · Cards · Desk            (unchanged; Settings stay behind the Field Agent menu)

Home
├─ Continue           the one thing in progress: a Story chapter, a Ladder storey or a live bout
├─ Today row          → Today
└─ Bulletin           World Changes posts · Office Pool (weekly bracket) · Department Rivalry (season meter)

Story  (tab)          "Live their story."
├─ The Saga: arcs → chapters → board                     (Classic boards, Renewal Hearing, Night Book view retired)
├─ Arc Ledger + Highlight Binder ("Filed before the Saga" receipts for Classic wins)
├─ World Changes · Corkboard
└─ Personnel Files (Pay Grade stamps shown) · Backstory

PLAY  (tab)           one ticket, one Fight
├─ Quick Duel · Tag Team · Free-for-All · Boss Blitz (+ Cases tab, ex-Case Files)
│     house rules: Quota (Hit Your Numbers) · Escalate to HR · existing rules
├─ Corporate Ladder   "Climb with your own fighter."
│     ├─ Start a run: your fighter (choose a Pay Grade) | Temp contract (Hiring Round draft)
│     ├─ Standing Orders · Timesheet
│     └─ Floors (Former Employees ghosts appear here)
├─ Fight a Friend (pass-and-play, postcards; Escalate)
└─ Story tile → Story tab

Desk drawers
├─ Play:    Quick Duel · Story Mode · Corporate Ladder · Fight a Friend                      (6 → 4)
├─ Today:   Today  [Memo of the Day · Contract of the Day (ex-Daily Bout, streak kept;
│                   weekends: Night Shift board) · 3 contracts (one per tier, 2-day in-tray,
│                   1 reroll, full-board bonus) · weekly: Quarterly Review · Lost & Found row]  (3 → 1)
├─ Collect: Card Library · Collection (+ Lost & Found at the Pack Counter) · Wardrobe · Card Forge
│           · Personnel Files · Instant Replay (+ Redo the Meeting)
└─ Learn:   The Fundamentals · Kata Problems (+ Your redos) · Quick Start · Full Rules
            · Field Manual (a Modes tab explains the four jobs)

Not in any player navigation: #lab (Design Lab) and the Ideas Lab (dev only, not in production builds).
```

- **Modes in `content/modes.json`:** 16 now, 12 after. Old `evidence` records are combined into the surviving mode, so
  nothing the player has opened locks again.
- **Old routes redirect** with `replace`: `#daily`, `#review`, `#cases`, `#jobs` and
  `#campaigns/story/classic|hearing|night-book`.

---

## 4. Workstreams and what the owner will see

| WS | Workstream | What the owner sees when it is done |
|---|---|---|
| **A** | **Land what's running:** the Founder frame/title fix, the Gold Stars port, Story v1 board retirement, the Corporate Ladder decisions and tuning, repo cleanup stage 1, sp-retire finishing (Forge First Printing side, old engine modules, data trim, M13 with the Combo Deck), the rest of the mobile audit (33 of 97 left), bug-hunt backlog 3 | The Founder frame and title show up. Gold Stars work on current cards. Only the Saga is left in Story. The Ladder feels fairer. Phone pages are fixed. The First Printing is gone from the code. |
| **B** | **Clean repo:** one repo under the original name, no "v2", trash taken out (orphan scripts, dead exports, dead CSS, First Printing leftovers), feature folders, a `docs/code-map.md` glossary (player name → folder), and the drop-in content folder | One repo link. A newcomer can find "the Ladder" in `app/ladder/`. ChatGPT content files dropped into the content folder are checked by `game:check` and just add gameplay. |
| **C** | **One auto-play runtime** (autoplay M0–M9) | Every bout that plays itself behaves the same way. You can Take over and Hand back anywhere: Story, the Ladder reel, the Quarterly Review and the pop-up. Every auto bout can be watched back. The agent no longer cheats. |
| **D** | **Game map:** Story vs Ladder identity, reserved words, Story renames, the one engine run layer, the Today merge, Cases into Boss Blitz, menu 16 → 12 | Fewer places to look. Each mode says in one sentence what it is for, and the drawers shrink from 6 + 3 entries to 4 + 1. |
| **E** | **Job Board v2:** Phases 1–3 (Dispatch out, fee leak closed, a fixed 3-tier board, in-tray, reroll, bonus, compact rows, bonus clauses, Story epilogue hooks) | A short, hand-played daily board that fits on a phone screen and keeps posting work after Story chapters end. |
| **F** | **The 10 ideas, done well the first time:** foundations F2–F5 (scoring vocabulary, draft runs, ghost shape, one earn-rules change), then the ideas in three waves, then the cloud layer | All ten are playable on the real mat, in both themes, on phone and desktop. Nothing feels empty with one player. |
| **G** | **Long pages:** LP-1 to LP-8 from 2.1, plus the Combo chip copy | Task pages fit in about 1.5 phone screens. Rules read one section at a time. |
| **H** | **Clean code:** P0 guardrails, then storage (`defineRecord`), the typed `engine/index.mjs`, breaking the cycles, the route table, one `fileResult` reward door, splitting the giant functions, no silent catches, behaviour tests instead of source-text tests, and `docs/code-conventions.md` linked from AGENTS.md | Fewer bugs and faster changes. Tests run in a fast tier and a slow tier. CI blocks new mess. |
| **I** | **Later backlog:** backlog 4 (gameplay logic), then backlog 6 (the Office Memos rules builder, last) | Memo of the Day grows into a full rules builder for house memos. |

**"Done well the first time" checklist** (every UI or idea PR):

- a seeded simulation that proves the rewards and balance (Merit per minute against the Ladder and Story);
- built on the real shared mat, never a bot-only prototype path;
- light and dark designed together;
- checked at 360, 390, 820 and 1360 px;
- keyboard and focus return;
- reduced motion;
- 44 px touch targets;
- no accidental green;
- `npm run build`, `npm test` and `npm run budget` all pass;
- a save-migration test showing nothing is lost;
- the matching Ideas Lab prototype is deleted.

---

## 5. Schedule

**How it works:**

- Each **lane** is one cloud session.
- Lanes in the same wave touch **different files**.
- Arrows (→) inside a lane are sequential.
- **Hot files have one owner per wave:**
  - mat: `quick-duel-table.tsx`, `phone-mat.tsx`
  - receipt: `match-result.tsx`
  - `content/packs.json`
  - Ladder files: `field-test*`, `ladder-*`
  - shell: `companion-app.tsx`, `site-navigation.ts`
  - `app/play/play-setup.tsx`
  - `engine/economy/collection.mjs`, `app/career/career.ts`
  - `globals.css`, `playtest.css`
  - `package.json`, until the test glob lands
- Times are real wall-clock for the longest lane, plus merge and review overhead.

### Wave 0: now (finish what's running and add guardrails) — about 1.5 h

| Lane | Work | Notes |
|---|---|---|
| 0a | Founder frame/title fix | Tiny. Merge first. |
| 0b | Story v1 board retirement (after `story-v2-m3` merges) | One save migration (`paper-fu-story-mode-v1` → Saga ledger receipts, with a backup key), redirects, no Gold Stars for Classic wins |
| 0c | Gold Stars port to the Second Printing | Merge after 0b if they share Story ledger or receipt files |
| 0d | Corporate Ladder decisions, sims and **data** tuning | Guardrails from 2.3. Data only (`content/field-test.json`), so it does not conflict with WS-C. |
| 0e | sp-retire finishing: 4c, the Forge First Printing side, the data trim, **M13 including CS-1 (Combo Deck and station deleted, ∞ chip copy)** | Hot: `engine/game-base.mjs`, the mat. Nothing else touches the mat in this wave. |
| 0f | Repo cleanup stage 1 (delete `redesign/`, old docs, review pages, merged branches) + the drop-in content folder design | No code paths |
| 0g | Mobile-audit batches (the remaining 33) + bug-hunt backlog 3 | CSS. Small PRs, merged as they're ready. |
| 0h | **P0 guardrails:** `scripts/check/code-health.mjs` + baseline, the `test` / `test:slow` split, a shared `tests/fixtures/game.mjs`, and **seeded equivalence digests for every runner** (autoplay M0: Ladder one-tap and styles, Story watch / quick-file / take-over / hand-back, Quarterly, dispatch, sparring, Forge sparring, Ideas Lab, the career reducer, a save round-trip) | New files only. The **test glob and the final digest pinning land last in the merge train**, on the code that actually ships. |

**Merge order:** 0a → bug fixes as ready → 0b → 0c → 0e → 0d → 0f → 0g batches → 0h (glob + digests).

### Wave 1: the Great Rebase window (sequential, one session, short freeze) — about 2–2.5 h

This is the only full freeze. Feature branches are merged or parked first.

1. Freeze and confirm every wave 0 branch has merged. Delete merged branches, and park unmerged work as patches.
2. **Take out the trash** (clean-code P1, except dead CSS):
   - remove the remaining First Printing mentions and the one-value `edition` plumbing;
   - delete the 20 orphan scripts, or move the useful ones to `scripts/probes/`;
   - delete verified dead exports;
   - delete the duplicate `finishedFacts` in `auto-battle-controls.ts`, the legacy `engine/cli.mjs` and `Game.botTurn`
     with the `bots.mjs` bot, and the `"first-printing"` default in `away-sim.ts`.
3. **"v2" sweep:** package name, README, docs, routes, and script and test names. Save keys stay.
4. **Folder layout and role renames** in one scripted commit (`git mv` + import rewrite + test paths). The equivalence
   digests must stay byte-identical. Write `docs/code-map.md`.
5. **Repo move** (the owner's pick, 2.8):
   - make a backup bundle;
   - tag `archive/v1` in the original repo;
   - replace its `main`;
   - optionally purge deleted heavy folders from history with `git filter-repo`;
   - re-point deploys;
   - verify the site and saves on the new URL.
6. Unfreeze. Every later session starts from the new repo.

Why here: the autoplay study wants the history rewrite before its big M1–M2 steps, and the clean-code study wants
the renames and folder move in the same window. Doing all three at once makes every branch rebase only once.

### Wave 2: foundations (6 parallel lanes) — about 1.5 h

| Lane | Work (→ = sequential) | Real |
|---|---|---|
| 2a **Auto-play core** | M1 one policy table and seat controllers (delete the 6 wrappers) → M2 session into `engine/bout/`, plus the recorder, `cutAt` / `handBack` / `controlSummary`, `playOut`, `SavedSession` format 2 (format 1 stays readable forever) | ~20 min |
| 2b **One run layer** | Overlap M2: a shared `engine/run/` (dealer, effects, seeds, consolation, policy runner as data rows). Move Ladder run rules and Standing Orders from `app/` to `engine/ladder/`. `ladder:measure` and `story:check --sim 200` must be identical. | ~36 min |
| 2c **Job Board Phase 1** | Delete Dispatch → save v3 migration (pays uncollected wins exactly once) → the fee as a receipt line → one settle path, one seeded RNG, one local-day function | ~30 min |
| 2d **Idea foundations** | F2 scoring vocabulary (shared with Job Board bonus clauses) · F3 draft module · F4 ghost shape (new engine files) → **F5 one earn-rules PR in `packs.json` after 2c merges** | ~50 min |
| 2e **Platform clean code** | Route table out of `companion-app.tsx` (a 1 h mini-freeze on the shell) → `defineRecord` storage helper (one store per PR) → typed `engine/index.mjs` + `.d.ts` → break 5 of the 6 cycles (the `engine-session` cycle goes to 2a) | ~1 h |
| 2f **Long pages and identity copy** | LP-2 Card Library, LP-3 Collection/Forge, LP-5 Rules, LP-6 Tag/Boss setup (after 2c, which also touches `playtest.tsx`) · overlap M0 identity charter + M3 Story renames and the reserved-words checks | ~40 min |

**Merge order:** 2e route table → 2a M1 → 2c → 2b → 2a M2 → 2d (F5 last) → 2f as ready.

### Wave 3: modes onto the runtime, plus the first ideas (5 lanes) — about 2 h

| Lane | Work | Real |
|---|---|---|
| 3a **Auto-play migration** (sequential) | M3 Story Ringside (Take over by lookup, one Hand back) → M4 Ladder one-tap and auto-continue, **plus mid-bout Take over** → M5 Quarterly (coaching calls as control entries, plus Take over) → M6 one bout worker (sparring, Forge, Story odds) → M7 replay readers on the recorder → M9 delete the copies and write `docs/auto-play.md`. One `<BoutReel>` replaces the reel dialog and the dock stage during M3–M5. | ~55 min |
| 3b **Ladder lane** (one owner for the Ladder files) | "Your agent" = Auto style, re-measured with the Ladder session's sims → LP-1 Ladder run view → **Pay Grades** → **Hiring Round** (Temp contract, on F3) | ~1.75 h |
| 3c **Job Board Phase 2** | 3-tier board, in-tray, reroll, full-board bonus, compact phone rows, Foil Sheet punch card | ~20 min |
| 3d **Ideas, wave 1 (off the Ladder)** | **Redo the Meeting** (after 3a M7 lands `cutAt` on the recorder; owns `match-result.tsx` this wave) · **Lost & Found** (Collection) | ~40 min |
| 3e **Engine giants** (clean-code P4, engine) | `createEconomy` → `engine/economy/*` · `effect-program.step` → an op handler table · `host()` → capability adapters · condition and effect registries · `withBossSeat` composed. All with byte-identical digests. | ~50 min |

**Merge order:** 3a M3 → 3a M4 → 3b agent re-measure → 3a M5–M9 → 3e (before wave 4 adds engine actions) → 3c, 3d
and the rest of 3b as ready. The Ladder session re-runs its final sims after 3a M4.

### Wave 4: Today, the mat ideas and the menu (5 lanes) — about 2 h

| Lane | Work | Real |
|---|---|---|
| 4a **Today** | Overlap M4: the Today page (Contract of the Day keeps the Daily streak, the Quarterly weekly slot, Memo of the Day replaces the Building Notice, the Night Shift on weekends, Lost & Found row) + LP-8 task tabs → Job Board Phase 3 (bonus clauses on F2, Story epilogue hooks, code only) | ~1 h |
| 4b **Mat lane** (one owner for the mat) | LP-7 tablet team sheet → **Hit Your Numbers** (Quota table option, perk choice in the engine, mat HUD, Today quota contracts) → **Escalate to HR** (generic engine actions, house rule, bot rollouts) | ~1.75 h |
| 4c **Ladder lane** | **Former Employees**, local: your own ghosts plus a seeded staff roster on floors | ~40 min |
| 4d **Bulletin lane** | **Office Pool** → **Department Rivalry**, local | ~40 min |
| 4e **Cases** | Overlap M5: Case Files becomes the Boss Blitz Cases tab (record kept) | ~10 min |

The **menu change (overlap M6)** goes last, once all homes exist: `site-navigation`, `modes.json` evidence unions,
mode unlocks, search aliases, redirects and nav tests, in both themes. It takes about 10 minutes.

**Merge order:** 4e → 4a Today → 4b in its own order → 4c → 4d → menu.

### Wave 5: clean code finish and cloud (4 lanes) — about 1.5 h

| Lane | Work |
|---|---|
| 5a | Clean-code P3-B: one `fileResult(receipt, source)` reward door, which removes the 7 "is this a career?" gates. P3-D: one verdict shell, one `launch(event)`, one progress tracker, only where the shapes really match. |
| 5b | P4 app splits: `QuickDuelTable` into hooks and panels, `FieldTestPage` / the Ladder page, `CardForgePage`, `PackCeremony`, `SetupView`. Route the 107 silent catches through `softFailure`. Replace source-text tests with behaviour tests. |
| 5c | Dead CSS removal (all mobile and UI work has merged), the `docs/code-conventions.md` charter linked from AGENTS.md, and health baseline shrinkage |
| 5d | **Cloud "Migration 3: community":** ghosts, pulls and the rivalry tables with RLS and a per-user cap. The SQL goes in `docs/supabase-setup.md` for the owner to run once. Cloud rows add to the game but are never required. |

### Wave 6: backlog — about 1–2 h (scoped when reached)

- Backlog 4, gameplay logic.
- Backlog 6, the **Office Memos rules builder**, last. It grows from Memo of the Day and is built on table options and
  the F2 scoring vocabulary.

### Totals

- **Deduplicated work:** about 500 old agent-hours.
  - Overlaps counted once: Classic retirement, Dispatch, the Today page, the scoring vocabulary, the bout-runner
    cleanup.
  - Done one after another, that would be about 17 h of real time.
- **With the lanes above:** about **11–13 h of real wall-clock** across waves 0–6, if merges are prompt. Merge and review
  latency, not the work, sets the calendar.
- **At most 6 cloud sessions run at once,** in wave 2.
- **Owner checkpoints**, after waves 1, 3 and 4, are optional play-throughs; nothing waits on them except wave 1's repo
  step.

---

## 6. Risks

| Risk | Mitigation |
|---|---|
| **Merge conflicts** (967 commits on main since Dec 1; the biggest files are the hottest) | One owner per hot file per wave. The test glob ends the `package.json` conflicts. The route table comes out early. Renames and folder moves happen only in the wave 1 window. Merges are small and frequent. |
| **Silent behaviour drift** in refactors and the runtime move | Seeded equivalence digests pinned at the end of wave 0 (winner, rounds, HP, decision hash, receipt). Refactor PRs may not change a digest. A changed digest means a feature PR with the owner's balance sign-off. |
| **Save loss** | Each migration is versioned once, with a backup key and a fixture test on a real exported save. The migrations: Classic Story, Job Board v2 → v3 (Dispatch paid exactly once), Daily streak into Today, Night Shift history, Cases, `SavedSession` format 2 (format 1 readable forever), the Pay Grade field, `modes.json` evidence unions, and the Gold Stars port. No storage key is renamed. |
| **Economy drift and new pay paths** | Every new rate goes through the one F5 earn-rules PR. Merit per minute is checked with `progression-measure`, `ladder:measure` and the Story sim after 2c, 3a M4, 3b and each idea. Redo is gated by `practice`. |
| **"Your agent" unification changes difficulty** | It is a measured balance change inside the Ladder lane, retuned to the Ladder session's target win bands and the Story sim before merging. |
| **The repo move** (lost branches, broken deploys or links) | Freeze first, backup bundle, `archive/v1` tag, deploy checklist, verify saves on the new URL. The old repo is archived, not deleted, until the owner is happy. |
| **Over-merging modes, or the owner missing the Night Shift / Building Notice** | Both are moved, not deleted. Story and the Ladder stay separate. Every default in §2 can be reversed with one reply. |
| **Behaviour-sensitive files** (`app/play/play-setup.tsx`, the engine) | Changes there are pure deletions (Dispatch's away filter) or guarded by digests. Never branch on a card ID or name. Perks, quotas, stakes and grades are JSON plus generic resolvers. |
| **Bundle budgets** | The host, reel and engine session stay lazily loaded. `engine/index.mjs` has no side effects. `npm run budget` runs in every PR. |
| **Slow tests slow every merge** (the full suite took over 15 minutes) | Split `test:slow` in wave 0. The default suite gets a small seeded sample. |
| **Social ideas feel empty with one player** | Own ghosts, seeded NPC staff and pace curves. Cloud rows are additive. |
| **Light/dark drift in a 6-lane rush** | The per-PR checklist in §4. Both themes are checked at 4 widths before merging. Look for accidental green before every hand-off. |

---

## 7. What only the owner can do

1. **Pick the repo option:** overwrite the original `dojo-deckbuilder` repo (recommended) or start a third repo. Then,
   in the wave 1 window:
   - give the session push access to the original repo and allow one force-push to its `main` (lift branch protection
     for that push only);
   - re-point the site's deployment, and the custom domain if there is one, to that repo;
   - if the site URL changes, update the Supabase Site URL and redirect URLs;
   - archive the old repo once you're happy.
2. **Run the Supabase SQL "Migration 3: community" once** in wave 5. It will be pasted ready in `docs/supabase-setup.md`.
3. **Send the Buy Me a Coffee link** when it's built, so it can be wired in.
4. **Optional vetoes:** reply only if you disagree with a default in §2. The ones most worth a look:
   - Night Shift moving to Today on weekends;
   - Hiring Round as a Ladder run start;
   - your agent no longer peeking;
   - Foil Sheet as the punch card prize.
5. **Write content one piece at a time, never in bulk:** new card copy and flavour after Phase 1 is approved, and
   Story epilogue contract briefs. You, ChatGPT or Tommy can drop these files into the content folder.
