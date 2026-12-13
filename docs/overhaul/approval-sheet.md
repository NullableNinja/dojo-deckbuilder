# Story Mode + Corporate Ladder overhaul: approval sheet

## Director's cut

1. In Story you walk the case: every die, tile, option and bout shows what is at stake before you commit, and the testimony order stays exactly as canon set it.
2. The board is worth watching: dice rules arrive one at a time, objectives and gates change from chapter to chapter, and what you do on the walk changes the boss you meet.
3. The Ladder is the temp's own climb, with floors dealt by seed, phased job-title bosses, fighter quirks and a Daily Climb; it shares Story's events, reel and token but not its board.
4. Pay runs on one target table and one reward door: hand play clearly earns more than watching or quick-filing, Story stays Timesheet-exempt, and no finite content can be farmed.
5. Every moment ships in light and dark with a reduced-motion twin and 44px targets, using ember for action and brass for certification, never green as the brand.

Key: (impact/effort, mode). Every visual line implicitly includes both themes, a reduced-motion twin, seeded RNG only and no card-ID branching. Continuity notes sit inside the sources bracket.

## Recommended first wave

- **P-001** One pay target table
- **P-130** By-hand vs Auto pay chip, with Fight as the primary button
- **P-153** Effect chips under every event option
- **P-189** Signed plain wording for item effects
- **P-261** Fix bosses that are easier than their own chapter's fights
- **P-202** Skip to the roll, with skipped scenes filed to the Ledger
- **P-203** First-visit hero card ("Begin: The Dish")
- **P-107** Default tile names and map legends
- **P-108** Consequence chip on each keep button
- **P-008** Pay sheet and "What you earn" card
- **P-028** Today rows for the Night Shift and the Notice climb
- **P-036** Story and Ladder lines in "While you were out"
- **P-042** "So close" band on near-miss losses
- **P-132** Standing Orders stop on rare events and on bosses
- **P-146** Collapse Autopilot into one chip
- **P-058** One useFx() hook
- **P-067** Unattended play capped at the quiet effect tier
- **P-071** Landing stamp slam
- **P-241** Preselect the last fighter
- **P-242** Floor 1 briefing
- **P-237** Boss dossier at the infirmary
- **P-233** "Floor cleared" save point

## Needs an owner decision

- **Payout numbers** (P-001 to P-005): approve the target table, the size of the hand bonus, the bout-kind pay and the quick-file share (proposed 0.4) before the sim tuning.
- **Clipwell staging** (P-221): I recommend keeping D-03's contextual mini-boss and deepening his phases; restaging him as final-boss would reopen D-03.
- **Energy-style limits** (P-040): I recommend no roll cap and a daily Lucky Die bonus instead, which keeps Story always open.
- **Attrition** (P-026, P-181): the Ladder full heal becomes an opt-in burden rather than a base-rule change, and Story rests are capped at 2 per board (Dinner still always heals).
- **Dice on the Ladder** (P-231, P-118): choose between one keep-one corridor roll on half floors plus dice-tray gambles, or keeping the Ladder fully dice-free.
- **Replay pay ceiling** (P-006, P-007, P-050): set the weekly rerun cap and the one-time replay goals so Story replays never beat the Ladder.
- **Ladder economy numbers** (P-021, P-022, P-024, P-025, P-034): elite Petty Cash, merchant tuning, prices for shredding and the Spare Uniform, and when the Pay Grades pay rule turns on.
- **Reminders** (P-037, P-038): whether to ship an app badge or opt-in notifications at all.
- **Loss softeners** (P-018, P-019, P-225): how much consolation scales up, how big the Ladder head start is, and the in-run cost of "Retry from the gate".
- **References** (P-244): add boon or event unlocks on top of the canon max HP.

## A. Payouts & economy

- [ ] **P-001** (high/S, both) Write one pay target table into docs/progression.md (hand Quick Duel ~650, Story first clear ~850, Story replay ~400, Ladder ~880, Job Board ~880, watched Auto at most 60% of hand, unattended play inside the Timesheet, Story replays never above the Ladder) and tune every lane against it. (sources: EXPERIENCE-003)
- [ ] **P-002** (high/M, story) Add earnRules.storyChapter through fileIdeaPay so that first clears and Gold Stars pay Merit plus a Booster Ticket or Stub, tuned with the seeded sim to about 850 Merit/h by hand. (sources: EXPERIENCE-001)
- [ ] **P-003** (high/M, both) Pay Story bouts by bout kind in data (fight, carbon, elite, boss) through a generic resolver keyed on receipt.boutKind, never on chapter IDs. (sources: EXPERIENCE-002)
- [ ] **P-004** (high/M, story) Add a "signed in ink" hand-play bonus scaled by handShare through fileIdeaPay, shown as an ink stamp on the receipt, with a seeded test proving hand play out-earns watched and quick-filed play on the same bout. (sources: CRITIC-A-020, MOBILE-003; continuity: the Dec 12 Timesheet exemption stays, so the hand premium comes from this bonus)
- [ ] **P-005** (high/S, story) Pay quick-filed routine bouts a lower data share (proposed 0.4) through fileResult with a quick-file source, and print all three prices on the bout card. (sources: CRITIC-B-040, EXPERIENCE-005)
- [ ] **P-006** (high/M, story) Decay the replay share per bout tile per chapter (1, then 0.5, then 0) to close the quick-file-then-throw-the-boss loop, verified with a seeded probe. (sources: EXPERIENCE-004; continuity: the Timesheet-charge option is dropped because it reverses the Dec 12 exemption)
- [ ] **P-007** (medium/M, story) Add replay goals per chapter in data (no Spare Uniform used, under N rolls, all witnesses), each paid once through fileIdeaPay and shown as checkboxes on the chapter card. (sources: CRITIC-A-029; continuity: each goal pays once, so Story stays not farmable)
- [ ] **P-008** (high/S, both) Put a one-line pay sheet on each start card (expected Merit, hand vs Auto, Timesheet status) and a "What you earn" card on the Ladder pick screen listing each currency, where it is spent and whether it leaves the run, all read from earnRules. (sources: EXPERIENCE-007, CRITIC-A-074)
- [ ] **P-009** (medium/S, story) Add a brass "Merit this chapter" figure to the run strip and a chapter-end payroll slip listing each bout's pay and hand share. (sources: EXPERIENCE-006)
- [ ] **P-010** (low/S, both) Label both auto controls with the same Timesheet badge ("Counts against Timesheet" / "Story: never capped"), worded as on the payroll slip. (sources: EXPERIENCE-038)
- [ ] **P-011** (medium/S, both) On approach, show the in-run balance beside the cheapest price, light a shop in brass when at least one offer is affordable, and tick coins up on wins (number only under reduced motion). (sources: CRITIC-A-092, EXPERIENCE-026)
- [ ] **P-012** (medium/S, story) Introduce Receipts with a taped note and a stopbar counter the first time any are earned, instead of through an error message. (sources: CRITIC-A-018)
- [ ] **P-013** (medium/S, story) Show current HP and deck count in the board shop header, with a before-and-after preview on each perk. (sources: CRITIC-A-052)
- [ ] **P-014** (medium/S, ladder) Show "HP 18 → 14" on HP-priced vending buttons and warn when the result would fall below the next bout's expected damage. (sources: CRITIC-A-093)
- [ ] **P-015** (medium/S, story) Tie each objective reward to its objective's theme and scale it by act. (sources: CRITIC-B-006)
- [ ] **P-016** (high/S, story) Vary first-clear material by act or protagonist tag, and give selected chapters a unique cosmetic or card stamp, all paid through the reward door. (sources: CRITIC-B-007)
- [ ] **P-017** (high/M, story) Give each arc completion one signature unlock in data (a perk added to the arc pool, a die, a Ladder event or a cosmetic). (sources: CRITIC-B-008)
- [ ] **P-018** (medium/S, story) Scale loss consolation up by the share of boss HP dealt, never paying less than today. (sources: CRITIC-B-037; continuity: today's consolation is the floor, because "a run is never wasted")
- [ ] **P-019** (medium/M, ladder) Move consolation to the shared run layer so a lost climb banks a non-compounding head start (Max HP or a reroll) for that fighter's next climb, with the numbers in data. (sources: MOBILE-021)
- [ ] **P-020** (medium/M, story) Theme shop stock per act, add rare stock on exact landings, and add a Receipt sink at the boss gate framed as filing an objection (a seat twist). (sources: CRITIC-B-028; continuity: framed as an objection rather than a bribe, which would cut against the anti-greed tone)
- [ ] **P-021** (high/S, ladder) Pay elites more Petty Cash than a bout (proposed 3) plus a guaranteed uncommon boon. (sources: CRITIC-B-089)
- [ ] **P-022** (medium/S, ladder) Tune Petty Cash income against shop prices so a merchant visit is a choice between two items, measured with ladder:measure. (sources: CRITIC-B-090)
- [ ] **P-023** (medium/S, ladder) Add a hand-only "clean floor" bonus (no Infirmary used) through fileIdeaPay. (sources: CRITIC-B-098)
- [ ] **P-024** (medium/S, ladder) Allow shredding any card, at a higher Petty Cash price than starter cards. (sources: CRITIC-B-100)
- [ ] **P-025** (low/S, ladder) Sell one Spare Uniform per run at the merchant for a high Petty Cash price. (sources: CRITIC-B-104)
- [ ] **P-026** (high/S, ladder) Offer "no full heal between floors" as a Pay Grade burden or an Infirmary trade, rather than changing the base rule. (sources: CRITIC-B-069; continuity: turning the heal off by default would punish casual any-fighter climbs)
- [ ] **P-027** (medium/S, ladder) Tag each fighter not yet passed with a brass "First pass: +100 · Ticket" and sort those fighters first on the pick screen. (sources: EXPERIENCE-037)

## B. Retention & daily loop

- [ ] **P-028** (high/S, both) Add Today rows for "Tonight's Night Shift" and "Today's Building Notice climb", each counting as open only while its once-a-day bonus is unclaimed. (sources: MOBILE-001)
- [ ] **P-029** (high/M, story) Add a Night Shift punch card with milestone chests at 3/7/15/30/60 cumulative nights (it never resets and a missed night costs nothing), paid through a new earnRules.ideas rule via fileIdeaPay. (sources: MOBILE-002)
- [ ] **P-030** (medium/S, story) Draw the Night Shift only from chapters the player has cleared, or from a spoiler-free side rota in data. (sources: CRITIC-B-038)
- [ ] **P-031** (medium/S, story) Add a daily Night Shift twist from the Ladder's notice deck, shared through engine/run/twists.mjs. (sources: CRITIC-B-039)
- [ ] **P-032** (high/S, story) Add a spoiler-free share card to the Night Shift receipt (shift number, rolls, boss HP, route grid, no names) under the Daily Bout share rules. (sources: MOBILE-028)
- [ ] **P-033** (high/M, ladder) Add a Daily Climb on the day's shared seed and Building Notice, with a data objective paying one Ticket Stub once a day through fileIdeaPay, today's best floor shown beside yesterday's, and an archive. (sources: CRITIC-B-102, MOBILE-015, CRITIC-A-096; continuity: auto bouts count at the auto-battle share)
- [ ] **P-034** (high/S, ladder) Turn on the Pay Grades pay rule once the seeded sim has set grants, with a per-fighter grade ladder and a first-clear milestone chest through fileIdeaPay. (sources: MOBILE-017)
- [ ] **P-035** (medium/S, story) Add a "Tomorrow" slip to the receipt with the next chapter's tease, when the next Night Shift posts (local midnight) and any Torn Page cliffhanger. (sources: MOBILE-006)
- [ ] **P-036** (high/S, both) Add Story and Ladder lines to "While you were out" (parked run, Night Shifts posted, PTO banked), each deep-linking to its page. (sources: MOBILE-009)
- [ ] **P-037** (medium/S, both) Show the count of open Today rows on the installed PWA icon via navigator.setAppBadge behind feature detection, keeping the in-app Today list as the real channel. (sources: MOBILE-007)
- [ ] **P-038** (medium/L, both) Add opt-in reminders under the Field Agent menu's Settings, at most one a day, with quiet hours and value-only copy that never guilts, local first and server push later. (sources: MOBILE-008)
- [ ] **P-039** (medium/M, both) Add an Attendance card that stamps any day with a hand-played Story or Ladder bout, files missed days as PTO up to the 3-day bank, and pauses rather than ever resetting. (sources: MOBILE-010)
- [ ] **P-040** (medium/M, story) Keep rolls uncapped and instead grant one Lucky Die (the existing loaded-die data) on the first board opened each day, spent only by a hand roll. (sources: MOBILE-011)
- [ ] **P-041** (high/M, story) Turn the Corkboard into per-act album pages with silhouettes and "n of m" progress, add a "Clues pinned 7/48" tracker on Story home, and pay a set chest per finished page through fileIdeaPay. (sources: MOBILE-012, CRITIC-A-045)
- [ ] **P-042** (high/S, both) On losses under a data threshold, add a "So close" band with the exact gap, the head start already banked and a one-tap "Try again with head start". (sources: MOBILE-020)
- [ ] **P-043** (medium/S, story) Add a Gold Star meter ("7/12 to the Act I chest") to the arc screen and receipt, reusing level-meter. (sources: MOBILE-023)
- [ ] **P-044** (medium/S, story) Add a "New contract posted on the Job Board" slip to the chapter receipt whenever a World Change posts one. (sources: MOBILE-031)
- [ ] **P-045** (medium/S, story) Make "Next chapter" the primary ember action on the receipt, and turn "Next on the docket" into a tappable title card with a 44px Play button. (sources: CRITIC-A-061, EXPERIENCE-035)
- [ ] **P-046** (medium/S, both) Add a "Next unlock" Clearance bar to Story and Ladder receipts, where a hand-played bout visibly fills more of the bar. (sources: MOBILE-036)
- [ ] **P-047** (low/M, both) Add a read-only "This week" strip on Today (nights worked, best floor, Quarterly damage, Bulletin Incident) that resets with the ISO week. (sources: MOBILE-037)
- [ ] **P-048** (low/S, both) Show resets as a plain local time announced once through aria-live, with no ticking countdown and no red urgency styling. (sources: MOBILE-041)
- [ ] **P-049** (medium/S, both) After a session length set in data, show a gentle "Office closing" slip that points to PTO banking up for the player's return. (sources: MOBILE-042)
- [ ] **P-050** (medium/M, story) Give each finished chapter a weekly "Rerun clause" challenge that pays a Gold Star or stamp once through fileIdeaPay, under a capped weekly total. (sources: MOBILE-043; continuity: the weekly cap keeps it below the Ladder per P-001 and stops a 168-chapter farm)
- [ ] **P-051** (high/M, both) Give each arc finale one World Change (ladder.eventAdd, banter.add or jobBoard.add) so that every Story act adds at least 2 Ladder events. (sources: CRITIC-B-046, CRITIC-B-095)
- [ ] **P-052** (medium/S, story) Have each Night Book flag award a card stamp or cosmetic through the reward door, on top of its callback line. (sources: CRITIC-B-052)
- [ ] **P-053** (medium/M, story) Add post-saga "Overtime" replays that reuse the Ladder's Pay Grade burdens through shared twists. (sources: CRITIC-B-055)
- [ ] **P-054** (medium/L, ladder) Let players export a Former Employee as a "Postcard Ghost" code that a friend can import to staff one floor, with the engine re-validating it. (sources: MOBILE-029)
- [ ] **P-055** (low/M, both) When Department Rivalry ships, count hand-played Story and Ladder K.O.s toward your side under the unitsPerDay cap. (sources: MOBILE-030)
- [ ] **P-056** (low/M, both) Tape today's Card of the Day when it appears in a Story or Ladder deal, and grant its stamp progress when it is played by hand, using the stamps rules data. (sources: MOBILE-032)

## C. Visual effects & sprites

- [ ] **P-057** (high/M, both) Add per-tier effect tokens on :root[data-effect-intensity] (scale, shake, count) and an fxBudget(kind) helper in app/ui/paper-fx.ts that every Story and Ladder effect reads. (sources: VFX-001)
- [ ] **P-058** (high/S, both) Add one useFx() hook covering reduced motion, intensity, autopilot and fast mode, so every new effect declares its still twin in one place. (sources: VFX-002)
- [ ] **P-059** (high/M, both) Build a small app/ui/paper-fx.tsx kit (InkSplat, StampSlam, TapeFlap, PaperFlash, BoardNudge, PaperConfetti) lifted from the mat primitives, using tokens only and giving each component a static twin. (sources: VFX-003)
- [ ] **P-060** (medium/S, both) Merge the roughly 8 duplicate stamp-slam keyframes into one pf-stamp-slam driven by the intensity tier, deleting each duplicate as its callers migrate. (sources: VFX-004)
- [ ] **P-061** (medium/S, both) Once the owner picks a shake in #lab, promote it as BoardNudge, shaking only the board or stage (0/3/6px per tier) and using a static ember outline under reduced motion. (sources: VFX-005; continuity: #lab stays internal and only the chosen variant moves)
- [ ] **P-062** (medium/S, both) Make PaperFlash a paper-white overlay capped at one flash per 400ms (WCAG 2.3.1) that is not drawn under reduced motion. (sources: VFX-006)
- [ ] **P-063** (medium/S, both) Replace hardcoded confetti and shadow colors with --pf-fx-paper, --pf-fx-ink, --pf-fx-brass and --pf-fx-shadow tokens defined for both themes, and check each effect in light and in dark. (sources: VFX-039)
- [ ] **P-064** (medium/S, both) Give every fx-kit component a required announce string for a polite role=status region, with guarded haptics at the same tier and none under reduced motion. (sources: VFX-040)
- [ ] **P-065** (medium/S, both) Keep effects compositor-only, cap live fx nodes per tier, skip effects while the tab is hidden, and seed every random layout from the run seed. (sources: VFX-041)
- [ ] **P-066** (medium/S, both) Extend the story-dev harness with ?fx=quiet|standard|high and a trigger list for every effect. (sources: VFX-042; continuity: dev-only like #lab and never shipped in production builds)
- [ ] **P-067** (high/S, both) Cap Autopilot and auto-continue at the quiet tier (hop and stamp only), so spectacle rewards hand play without touching payouts. (sources: VFX-027)
- [ ] **P-068** (medium/S, story) Have useFx() halve every duration and skip flourish layers in fast mode. (sources: VFX-028)
- [ ] **P-069** (high/M, both) Drive the Story peg and Ladder stop-to-stop walking with the existing hopFrom arc in board-token.tsx, keeping travelTimes so foley stays in sync and jumping instantly under reduced motion. (sources: VFX-007, CRITIC-A-032, CRITIC-A-101; continuity: board-token already hops, so this extends it rather than adding a second movement system)
- [ ] **P-070** (medium/S, both) Add an idle "breathe" on the token and standee only while a hand decision is pending, off under autopilot, in the quiet tier and under reduced motion. (sources: VFX-008)
- [ ] **P-071** (high/S, story) Slam the landing stamp at the reveal with an ink-splat ring, plus a token-owned stamp burst on reward spaces, both static under reduced motion. (sources: VFX-010, MOBILE-038)
- [ ] **P-072** (high/M, story) Throw the dice in an arc into the tray with bounces and a squash settle, tape-tick the kept die and fly its pip badge to the lit space, keeping the current tumble in the quiet tier and showing faces at once under reduced motion. (sources: VFX-011, CRITIC-A-055)
- [ ] **P-073** (medium/S, story) Give the gamble wheel a paper-tab flapper, a printed percentage on each segment and a stamped outcome, stopping at once under reduced motion. (sources: VFX-013, CRITIC-A-054)
- [ ] **P-074** (high/M, story) Add a pure, unit-tested sagaFxFor(log, timing) table keyed on log kind, so every outcome that today has only a sound also gets a visual. (sources: VFX-014)
- [ ] **P-075** (high/S, story) Burst a brass seal on the level chip before the LevelUpSheet opens, static under reduced motion. (sources: VFX-015)
- [ ] **P-076** (high/M, story) Give bouts a VS splash with facing portraits sliding in, a name plate and a stamped phase count, plus an optional per-boss backdrop slot in the existing story art folder format. (sources: VFX-016, CRITIC-A-013; continuity: Clipwell's splash appears only at the Renewal Hearing, and the adjuster and Auditor never get one)
- [ ] **P-077** (high/M, story) Give boss-gate bouts an entrance (the board dims to ink, the gate tape tears, the boss drops in its entrance pose, its name stamps), with a static boss card under reduced motion. (sources: VFX-017; continuity: chapter bosses and the Renewal Hearing only)
- [ ] **P-078** (high/M, both) When a boss crosses a phase threshold, slam a clipped-paper phase banner with a new stamp per phase, with a static banner and an aria-live announcement under reduced motion. (sources: CRITIC-A-011, CRITIC-B-061)
- [ ] **P-079** (medium/M, story) Add a speaker step-forward bob and pose-keyed motion from the script's pose data, swapping poses only under reduced motion. (sources: VFX-018; continuity: Bobby and Davey never step, Mimen never "speaks", and juniors get no knockdown or dust-fall)
- [ ] **P-080** (low/S, story) Open each scene with a 180ms tape-strip wipe and a stamped place name, instant under reduced motion. (sources: VFX-019)
- [ ] **P-081** (low/S, story) Reveal Night Book captions with a tap-to-skip typewriter effect, showing the full text at once under reduced motion. (sources: CRITIC-A-043)
- [ ] **P-082** (medium/S, story) When a statement is collected, stamp "STATEMENT FILED 2/3" in brass and fly the item to the objective tracker, stamp only under reduced motion. (sources: CRITIC-A-033)
- [ ] **P-083** (high/S, story) On a chapter clear, print the receipt downward, slam a brass APPROVED stamp, tick up the Merit total and fire confetti at the tier count; a loss gets an ink-blot stamp and no confetti. (sources: VFX-020, EXPERIENCE-036)
- [ ] **P-084** (medium/S, story) Stamp first-clear Gold Stars into the total one by one (at most 10 shown), with only the final number under reduced motion and payouts still coming from careerStore. (sources: VFX-021)
- [ ] **P-085** (high/M, story) Make arc complete the top-tier moment: a brass seal inks across the spine, the keepsake slides into a folder and the next lead's cover is unmasked under "TESTIMONY CONTINUES" tape, all static under reduced motion. (sources: VFX-022, CRITIC-A-050)
- [ ] **P-086** (medium/M, both) Add a milestone Interoffice Envelope for arc completion and full climbs that reuses the pack-opening suspense, with seeded contents and printed odds, and a static receipt under reduced motion. (sources: MOBILE-022)
- [ ] **P-087** (medium/S, story) On first view, tear a paper mask off newly unlocked chapter tiles and stamp OPEN, recorded in story prefs, with a static "New" tab under reduced motion. (sources: VFX-023)
- [ ] **P-088** (medium/S, story) Slide a carbon-copy slip with a WON/LOST stamp over a quick-filed bout space, smaller than the hand-win effect. (sources: VFX-025)
- [ ] **P-089** (medium/S, story) Zip danger-token tape across a new curse chip, add a 3px BoardNudge and an ink splat on the hazard, with only a danger border under reduced motion. (sources: VFX-026)
- [ ] **P-090** (high/M, both) Give the reel lunge a wind-up, dash and return, an InkSplat at contact and a 60ms hit-stop on the high tier, with static damage text under reduced motion. (sources: VFX-029)
- [ ] **P-091** (high/S, both) Add a KO sequence (PaperFlash, K.O. stamp, BoardNudge at boss tier, dust puff), with a static stamp under reduced motion. (sources: VFX-030; continuity: no dust-fall on juniors, as in P-079)
- [ ] **P-092** (medium/S, both) Reuse the mat's hit-feedback primitives on reel standees for big hits, picking the tier from damage thresholds in reel data and never by card ID. (sources: VFX-031)
- [ ] **P-093** (high/S, ladder) Unroll each new floor upward, with stops popping in on a stagger before the token drops in, all shown at once under reduced motion. (sources: VFX-032)
- [ ] **P-094** (medium/M, ladder) Add an elevator ride between floors (brass car, doors, ticking floor dial, the existing bell), with a crossfade and an aria-live floor announcement under reduced motion. (sources: VFX-033, CRITIC-A-088, CRITIC-B-107)
- [ ] **P-095** (high/M, ladder) Give a won climb a promotion ceremony: a framed TEMPORARY badge, a brass PROBATION PASSED seal, confetti at the tier count and a run summary, all static under reduced motion. (sources: VFX-034, CRITIC-A-076)
- [ ] **P-096** (medium/S, ladder) End a lost run with a light "end of assignment" slip and a desk-box nudge, then focus the retry button, static under reduced motion. (sources: VFX-035; continuity: the joke is on the paperwork, never on the fighter)
- [ ] **P-097** (medium/S, ladder) Map each existing event kind to an fx primitive in a presentation-only app/ladder/ladder-fx.ts, leaving the canonical JSON untouched. (sources: VFX-036)
- [ ] **P-098** (medium/S, ladder) Stamp HIRED and staple a badge onto the chosen fighter, then hop the token into the lobby, static under reduced motion. (sources: VFX-037)
- [ ] **P-099** (medium/S, ladder) Tape picked kit items onto the clipboard and riffle rerolled offers, swapping instantly under reduced motion. (sources: VFX-038)
- [ ] **P-100** (medium/M, ladder) Proposed art slot: one portrait per floor boss (7 assets) in the Ladder art folder, used in the dossier, the VS splash and the map. (sources: CRITIC-A-102)
- [ ] **P-101** (low/S, both) Map a foley cue to each tile and stop kind in data, add a ledger "ka-chunk" for reveals that plays softer under autopilot, respect mute, and keep haptics as a guarded extra only. (sources: MOBILE-039, CRITIC-A-034, CRITIC-A-099)

## D. Board, dice & map

- [ ] **P-102** (high/M, story) Add a data-driven "introduces" list per chapter so dice rules arrive one at a time (plain die, then keep-one, then pocket and nudge, then special dice), each with a taped note the first time. (sources: CRITIC-A-002)
- [ ] **P-103** (medium/M, story) Give each arc a topology that suits its location, spend the rare shapes on act openers and finales, and have package-check warn when chapters in a row of an arc share a topology. (sources: CRITIC-A-005, CRITIC-B-002; continuity: done through the generator, never by hand-editing board.json)
- [ ] **P-104** (high/M, story) Give each act a tile-weight profile with per-kind ranges in package data, validated as ranges rather than fixed counts. (sources: CRITIC-A-006, CRITIC-B-001)
- [ ] **P-105** (medium/M, story) Give each act a mutation menu (swap, door, restock, tileState, transform) and add a harsher second mutation on lap 3. (sources: CRITIC-B-004)
- [ ] **P-106** (medium/S, story) Announce lap mutations with a taped notice and stamp each changed space in turn with a paper drop, showing all at once plus a list and aria-live under reduced motion. (sources: VFX-024, CRITIC-A-031, CRITIC-B-060, EXPERIENCE-033)
- [ ] **P-107** (high/S, both) Give unlabelled tiles a default name per tile kind from data, shown on focus, hover or long-press, add a collapsible legend to both maps, and show text labels under Ladder icons from 600px wide. (sources: CRITIC-A-014, CRITIC-A-105)
- [ ] **P-108** (high/S, story) Add a consequence chip to each keep button (Bout, -2 HP hazard, Shop, Story stop). (sources: CRITIC-A-015)
- [ ] **P-109** (high/M, story) Make crossroads and lane forks a real route choice from data-defined exits, with a preview card of the next 3 tiles and key rewards on each branch, and the nudge kept as a fallback. (sources: CRITIC-A-016, CRITIC-B-023, EXPERIENCE-040)
- [ ] **P-110** (medium/S, story) Name the currency and balance on shortcut tooltips, grey out shortcuts you cannot afford, and make shortcut cost a tile state that rises each lap or opens from an event. (sources: CRITIC-A-017, CRITIC-B-058)
- [ ] **P-111** (medium/S, story) Ink-stamp "GATE OPEN" on the gate tile, dim the board and outline the route in ember, with a static outline and a toast under reduced motion. (sources: CRITIC-A-012)
- [ ] **P-112** (medium/M, story) Show filed World Changes as stamped markers on the affected tile kinds of later boards, driven by data. (sources: CRITIC-A-051)
- [ ] **P-113** (low/S, story) Replace the loaded die's "choose 1-6" control with six 44px face buttons that preview each landing on focus. (sources: CRITIC-A-053)
- [ ] **P-114** (medium/S, story) Show the opponent portrait chip on bout tiles within dice range, and give elite tiles a brass border, a name plate and a tag from data. (sources: CRITIC-A-058, CRITIC-A-059)
- [ ] **P-115** (medium/S, story) Let a pocketed die or a nudge step around a telegraphed hazard, so dice skill pays off. (sources: CRITIC-B-029)
- [ ] **P-116** (high/S, story) Put an exact-landing bonus on every elite, shop and treasure tile in board data. (sources: CRITIC-B-030; continuity: through the generator inputs, never by hand-editing board.json)
- [ ] **P-117** (medium/S, story) Give each build die a trade-off in data, as the Third die's noPocket does (Sprint: no nudge; Slow: +1 XP per landing). (sources: CRITIC-B-031)
- [ ] **P-118** (high/M, both) Resolve gambles with a seeded throw from the shared dice tray against a target number so rerolls and nudges apply, with Standing Orders taking the safe option. (sources: CRITIC-B-044, CRITIC-B-075; continuity: gambles still cost at most 6 HP and keep a free Walk away, and the Ladder half waits on the dice-on-Ladder decision)
- [ ] **P-119** (medium/M, story) Before each roll, show "chance to reach" chips for the nearest key spaces, worked out from the tray's die faces with no RNG. (sources: EXPERIENCE-009)
- [ ] **P-120** (medium/S, story) Merge pair choice and Roll into one 44px segmented control that remembers the last pair. (sources: EXPERIENCE-010)
- [ ] **P-121** (low/S, story) Show persistent token chips with counts on the tray, which stay visible but disabled, with a reason, once spent. (sources: EXPERIENCE-011)
- [ ] **P-122** (medium/S, story) While a keep is held, trace a dotted ink path from the peg to the lit landing, with only a static landing outline under reduced motion. (sources: EXPERIENCE-034)
- [ ] **P-123** (medium/S, story) Ink in each walked edge in step with the hop and leave fading footprints, instant under reduced motion. (sources: VFX-009)
- [ ] **P-124** (medium/S, story) During hand decisions only, give lit landing spaces a gentle bob and the focused space a slow ember pulse, with a static double ring under reduced motion. (sources: VFX-012)
- [ ] **P-125** (medium/S, ladder) Show each half-floor route's two stops with effect previews and the elite twist or grudge marker. (sources: CRITIC-A-089)
- [ ] **P-126** (low/S, ladder) Add a landing option that trades HP for a peek at the next floor's Case and elite. (sources: CRITIC-B-103)
- [ ] **P-127** (low/S, ladder) Hide one stop per fork as "?" and reveal it from tags on arrival. (sources: CRITIC-B-106)
- [ ] **P-128** (medium/S, ladder) Pin the fighter's personal-best floor and the flags of Former Employees ahead on the climb map as near-goal markers. (sources: MOBILE-040)
- [ ] **P-129** (medium/M, ladder) Show Former Employees as named stops on the map with portrait chips. (sources: CRITIC-A-086)

## E. Autoplay & handoff

- [ ] **P-130** (high/S, both) Make "Fight it yourself" the primary ember button and show a two-column "By hand vs Auto" pay chip from earnRules before every bout. (sources: MOBILE-004, CRITIC-A-079)
- [ ] **P-131** (high/M, both) Move Standing Orders to engine/run as shared data and give Story Autopilot the same editable stop list, by default stopping on bouts, events, shops, HP under 40%, gambles, mystery spaces and Desk Item offers. (sources: CRITIC-A-019, EXPERIENCE-015, MOBILE-025)
- [ ] **P-132** (high/S, ladder) Make Standing Orders stop by default on uncommon and rare events and at every floor boss, with a "Supervisor sign-off" prompt. (sources: CRITIC-B-097, MOBILE-026)
- [ ] **P-133** (medium/M, both) Offer Careful, Balanced and Greedy order presets and Safe, Greedy and Shopper path styles as data, name the active one on the autopilot chip, and keep an expert edit view. (sources: CRITIC-A-080, EXPERIENCE-016)
- [ ] **P-134** (high/M, story) Have Autopilot take the plain throw and skip pocket and nudge play, so hand steering clearly earns more. (sources: CRITIC-B-032)
- [ ] **P-135** (medium/S, story) Add a per-run "At routine fights: ask / watch at 2x" preference that never auto-quick-files, while elites and bosses always stop. (sources: EXPERIENCE-017)
- [ ] **P-136** (medium/S, story) Add 1x/2x Autopilot speed and a "while you were rolling" strip listing the tiles passed and the HP change. (sources: CRITIC-A-039)
- [ ] **P-137** (medium/S, ladder) Add 4x and skip-to-result to auto-continue reels, defaulting to the one-line log under reduced motion. (sources: CRITIC-A-081)
- [ ] **P-138** (medium/M, both) Use one reel shell in both modes with a fixed button order (Skip on the left as a ghost button, Speed in the middle, Take over in ember on the right) and 44px targets. (sources: EXPERIENCE-018)
- [ ] **P-139** (medium/M, both) Add a brass "Played by hand 60% → +X Merit" meter to the reel and the mat HUD that updates at turn ends. (sources: EXPERIENCE-008)
- [ ] **P-140** (low/S, ladder) Add one Run Report line saying what hand play would have earned, computed from fieldTestRun rules with no guilt copy. (sources: MOBILE-027)
- [ ] **P-141** (medium/S, ladder) Tell players on the pick screen how far auto-continue is unlocked and that hand play pushes it higher. (sources: CRITIC-A-106)
- [ ] **P-142** (medium/S, story) Show Quick-file as disabled with a plain reason and an inline odds bar ("Auto-settle needs 75%; you have 48%"), and explain that elites and bosses must be fought or watched. (sources: CRITIC-A-021, CRITIC-A-040, EXPERIENCE-032; continuity: the threshold is read from rules.quickFile.minOdds = 0.75 and never hardcoded)
- [ ] **P-143** (low/S, story) Measure odds from 16 to 24 seeds, or show a range, before applying the quick-file threshold. (sources: CRITIC-B-041)

## F. Layout & controls (mobile)

- [ ] **P-144** (high/M, story) On narrow screens, give every board space a 44px hit area beyond its drawn dot and add tap-to-zoom around the token, checked in both themes. (sources: CRITIC-A-037, EXPERIENCE-021)
- [ ] **P-145** (high/M, story) Put HP with damage ticks, the Spare Uniform icon (stamped "Spare used" with the HP restored), Receipts and objective pips in one stopbar row. (sources: CRITIC-A-038, CRITIC-A-056)
- [ ] **P-146** (high/S, story) Collapse the Autopilot fieldset into one 44px segmented chip in the run strip, which the ember Stop control replaces while autopilot runs. (sources: EXPERIENCE-013, EXPERIENCE-014)
- [ ] **P-147** (high/M, story) Add a landscape board variant (fit to height, horizontal pan, follows the peg) and reserve a 16:9 art slot per chapter for later illustration. (sources: EXPERIENCE-019)
- [ ] **P-148** (medium/S, story) Add a 44px "Back to my piece" button that appears only when the peg is out of view, scrolling instantly under reduced motion. (sources: EXPERIENCE-020)
- [ ] **P-149** (low/S, ladder) Make the rung strip display-only, or raise rungs to 44px with a two-row wrap at 360px. (sources: EXPERIENCE-022)
- [ ] **P-150** (high/M, ladder) Add a short-landscape Ladder layout with the path scrolling on the left and the stop panel and primary action on the right. (sources: EXPERIENCE-023)
- [ ] **P-151** (medium/M, both) Use one shared action dock in both modes, with the ember primary bottom-right, the ghost secondary on the left and token chips above. (sources: EXPERIENCE-024)
- [ ] **P-152** (medium/S, ladder) Auto-scroll to the current stop (an instant jump under reduced motion) and pin the current floor header. (sources: CRITIC-A-087)

## G. Events, items & curses

- [ ] **P-153** (high/S, both) Render effect chips under every event option from its structured effects, in Story and on the Ladder. (sources: CRITIC-A-009, CRITIC-A-071)
- [ ] **P-154** (high/M, story) Add a seeded no-repeat guard for events across the Saga, stamp first-seen events "NEW", and have package-check flag event mixes that point at an empty deck. (sources: CRITIC-A-007)
- [ ] **P-155** (high/M, ladder) Track events seen across runs, weight unseen ones higher by seed, tape "NEW" on first sight, and list seen events in a Building Directory with rarity pips. (sources: CRITIC-A-068, MOBILE-014)
- [ ] **P-156** (high/M, story) Grow the Act II-IV event decks to at least 20 events each, or weight the act share by deck size. (sources: CRITIC-B-016)
- [ ] **P-157** (high/M, story) Add an arc-level event deck in a new, documented drop location so every chapter draws events about its own arc. (sources: CRITIC-B-017; continuity: arcs/*.json stays generated, existing formats stay unchanged, and new events cite canon EVT ids)
- [ ] **P-158** (medium/M, story) Shift the global event mix toward board, iou, curse and card effects that change how the next lap plays. (sources: CRITIC-B-018)
- [ ] **P-159** (medium/M, story) Give at least a third of events a second beat on a later lap through next-chains. (sources: CRITIC-B-045)
- [ ] **P-160** (medium/M, story) Propose incident slots for Acts II-IV and hand the writing to the writers' lane with a canon-log check. (sources: CRITIC-B-043; continuity: incidents are Night Book narration tied to EVT ids, so this lane proposes slots only)
- [ ] **P-161** (medium/S, both) Give options with empty effects, other than Walk away, a "then" payoff line, a little Petty Cash or a later next-chain beat. (sources: CRITIC-A-070, CRITIC-B-042; continuity: the free Walk away keeps its empty effects and gets no delayed sting)
- [ ] **P-162** (low/S, ladder) Give the 9 single-option events a real second option, or show them as a tap-to-dismiss Notice slip. (sources: CRITIC-A-069; continuity: no timed self-dismiss, which fails WCAG 2.2.1)
- [ ] **P-163** (medium/S, ladder) Add optional floor tags to events and weight events toward matching floors. (sources: CRITIC-A-072)
- [ ] **P-164** (medium/S, ladder) Make most office events band-specific, with higher-stakes events that appear only late. (sources: CRITIC-B-093)
- [ ] **P-165** (medium/S, ladder) Expand the Building Notice deck to 30 or more and give every Notice a small seat twist, keeping Quiet Floor as a rare comic beat. (sources: CRITIC-A-078, CRITIC-B-082)
- [ ] **P-166** (medium/M, ladder) Grow each half-floor deck (door, coffee-break, wager, errand) to at least 15 events. (sources: CRITIC-B-083)
- [ ] **P-167** (high/M, ladder) Add 10 or more rare, build-shaping events through content/additions/ladder-events. (sources: CRITIC-B-073; continuity: closed effect list only, each ending with a free Walk away)
- [ ] **P-168** (high/M, ladder) Bring iou, curse and next-chain into engine/run/effects.mjs as generic effect kinds the Ladder can use. (sources: CRITIC-B-074)
- [ ] **P-169** (medium/S, ladder) Give errands a due floor, after which an unfinished errand becomes a penalty IOU. (sources: CRITIC-B-084; continuity: taking an errand stays optional and Walk away stays free)
- [ ] **P-170** (high/M, ladder) Settle the Office Pool boss wager on the real bout outcome (turns or HP left), so hand skill pays. (sources: CRITIC-B-085)
- [ ] **P-171** (medium/S, both) Print the odds and payout on every gamble and wager option from data, reuse the GambleWheel on the Ladder, and announce outcomes through aria-live. (sources: CRITIC-A-098, EXPERIENCE-012)
- [ ] **P-172** (low/S, story) Let seasonal event sets add a board mutation or a die, not just events. (sources: CRITIC-B-056)
- [ ] **P-173** (medium/M, story) Add a dated Holiday Party event set on the local calendar that moves to a permanent archive afterwards. (sources: MOBILE-033)
- [ ] **P-174** (low/S, story) Draw empty-tile lines from a small seeded pool per act in package data, with no repeats within a chapter. (sources: CRITIC-A-023; continuity: the new lines come from the copy-sheet lane)
- [ ] **P-175** (medium/S, story) Change the duplicate "itchy" curse to a different generic bout effect, and give curse chips a "Cleared at" line that lights those spaces. (sources: CRITIC-B-019, EXPERIENCE-025)
- [ ] **P-176** (high/S, story) Give each curse its own clear condition in data (win a bout, pay at the shop, finish a lap, land exactly). (sources: CRITIC-B-020)
- [ ] **P-177** (medium/S, story) Add board curses (-1 pip, nudges locked, shop prices up) in the same curse schema. (sources: CRITIC-B-021)
- [ ] **P-178** (medium/S, story) Add events that trade a curse for a rare perk or a Desk Item, so the player chooses to take the curse. (sources: CRITIC-B-022)
- [ ] **P-179** (medium/M, ladder) Add Ladder "Write-ups" on Story's curse schema that clear at the Infirmary or the merchant. (sources: CRITIC-B-076)
- [ ] **P-180** (medium/S, story) Make a witness landing a choice between a loaner card for the next bout, Focus or XP. (sources: CRITIC-B-024)
- [ ] **P-181** (high/S, story) Cap Thursday Dinner rests at 2 per board and add perk-upgrade and curse-clear options alongside the heal. (sources: CRITIC-B-025; continuity: Thursday Dinner always heals, and the new options are additions rather than a trade)
- [ ] **P-182** (low/S, story) Scale Training by act, or offer a card copy or removal as a second option. (sources: CRITIC-B-026)
- [ ] **P-183** (medium/S, story) Add a locked Supply Closet state, opened with a key or Receipts, that pays from a rarer pool. (sources: CRITIC-B-027)
- [ ] **P-184** (low/S, story) Add a curse-clear option, or Receipts scaled by laps, to the lap bonus. (sources: CRITIC-B-059)
- [ ] **P-185** (high/M, story) Reduce the six max-HP perks to two in the offer weights and add build-defining conditional perks through the perks drop folder. (sources: CRITIC-B-033; continuity: no perk IDs are deleted)
- [ ] **P-186** (high/M, story) Let one perk carry across an arc's chapters as the arc keepsake, defined in data. (sources: CRITIC-B-034)
- [ ] **P-187** (medium/M, story) Add Desk Item batches per act through the deskItems drop folder. (sources: CRITIC-B-035)
- [ ] **P-188** (medium/M, story) Add once-per-chapter active Desk Items (reroll a boss intent, skip a hazard, peek at the next event) as generic effects. (sources: CRITIC-B-036)
- [ ] **P-189** (high/S, story) Render signed, plain wording from the engine's semantics ("Opponents start with 1 less HP") and unit-test that each label's direction matches the bout setup. (sources: EXPERIENCE-027)
- [ ] **P-190** (medium/S, story) Have passive items credit themselves in the log and strip ("+1 Receipt · tea towel") with a small tape flash, shown as a static tag under reduced motion. (sources: EXPERIENCE-028)
- [ ] **P-191** (medium/S, story) Re-weight Desk Item offers toward trade-off and engine-shaping items and retune lapBonus to +2 in data. (sources: EXPERIENCE-029)
- [ ] **P-192** (low/S, story) Show five desk slots ("Desk 3/5") in the strip and, at the cap, a "swap one out" prompt with the effects side by side. (sources: CRITIC-A-048, EXPERIENCE-030)
- [ ] **P-193** (medium/S, story) Make the keepsake a required pick card before "Play chapter N" enables. (sources: CRITIC-A-049)
- [ ] **P-194** (low/S, story) Show loaner cards with an "ON LOAN" tape and a loan duration taken from data. (sources: CRITIC-A-063; continuity: loaners are dealt per page, so "Yours for this arc" is dropped)
- [ ] **P-195** (medium/M, story) Add a Desk Drawer that records every Desk Item ever found with a first-find stamp, and award a cosmetic token for a complete act drawer. (sources: MOBILE-013)
- [ ] **P-196** (high/M, ladder) Add upgrade-a-card, fighter-tag and dice-tray boons on Story's perk schema. (sources: CRITIC-B-072)
- [ ] **P-197** (medium/S, ladder) Cap Pep Talk at 2 stacks, or make each stack cost max HP. (sources: CRITIC-B-071)
- [ ] **P-198** (low/S, ladder) Give HP-priced vending offers a higher rarity. (sources: CRITIC-B-099)
- [ ] **P-199** (high/L, ladder) Add a generic in-run card.upgrade effect kind for boons and the merchant. (sources: CRITIC-B-101; continuity: not called a "stamp tier", and card names and IDs never change)
- [ ] **P-200** (high/L, both) Merge the Story and Ladder effect and item schemas into one engine/run resolver with per-mode currency aliases. (sources: CRITIC-B-108, EXPERIENCE-031; continuity: existing JSON keys and drop-folder schemas stay readable through the aliases)
- [ ] **P-201** (medium/M, both) Share one band-tagged twist pool between Ladder eliteTwists and Story elites. (sources: CRITIC-B-109)

## H. Story structure & pacing

- [ ] **P-202** (high/S, story) Add "Skip to the roll (filed to the Ledger)" on scenes and keep skipped scenes readable in the Arc Ledger, leaving the script beats intact. (sources: CRITIC-A-001, CRITIC-A-044; continuity: script.json is generated and restructuring beats is out of scope, so condensing goes to the copy-sheet lane)
- [ ] **P-203** (high/S, story) Show first-time players a single "Begin: The Dish" hero card and reveal the full arc shelf after chapter 1 is filed. (sources: CRITIC-A-025)
- [ ] **P-204** (high/M, story) Add a skippable, data-driven 3-tile mini-board walkthrough (roll, land, gate) at the Fundamentals stop. (sources: CRITIC-A-057)
- [ ] **P-205** (high/M, story) Add prologue.firstRunSeed, chosen by the seeded sim, so the first Gold Star and Keepsake arrive before minute 6. (sources: MOBILE-005)
- [ ] **P-206** (high/M, story) Make gate conditions per-chapter data (objective done with a bonus, key found, elite beaten, or a lap countdown that forces the boss), with early chapters needing 1 lap. (sources: CRITIC-A-003, CRITIC-B-003)
- [ ] **P-207** (high/L, story) Add generic objective resolvers through advanceObjective (exact landing, deliver from A to B, avoid N hazards, under N rolls, HP line, elite beaten without resting) and spread them across the acts. (sources: CRITIC-A-004, CRITIC-B-005)
- [ ] **P-208** (medium/S, story) Make the final lap always add something from data, and show the lap counter as "2/3". (sources: CRITIC-A-060)
- [ ] **P-209** (high/M, story) Show an estimated time and fight count on chapter cards, and mark core chapters and key vs side arcs so optional content reads as optional. (sources: CRITIC-A-024, CRITIC-B-049; continuity: no campaign node is deleted or merged, and IDs stay)
- [ ] **P-210** (medium/S, story) Let side arcs open in parallel within an act, while the key-testimony path stays in BIBLE §4.2 order. (sources: CRITIC-B-047)
- [ ] **P-211** (medium/S, story) On locked arcs, list the missing arcs by name as 44px buttons. (sources: CRITIC-A-026)
- [ ] **P-212** (medium/S, story) Mark stretch boundaries as bookmarks ("Good place to stop · 2 stretches left") and default the Night Shift and phones to the short board. (sources: MOBILE-024)
- [ ] **P-213** (medium/S, story) Add per-chapter difficulty steps in arc data, so each arc's last chapter is clearly the hardest. (sources: CRITIC-B-011)
- [ ] **P-214** (medium/S, story) Show a difficulty stamp on chapter cards and bout tiles, with a "tougher from here" notice at the first master chapter. (sources: CRITIC-A-042)
- [ ] **P-215** (high/M, story) Give each boss and elite phase 2-3 distinct intents from generic intent kinds in profile data (guard-up, multi-hit, drain), never branching on boss IDs. (sources: CRITIC-A-010, CRITIC-B-014)
- [ ] **P-216** (high/M, story) Give elites a seat twist and a guaranteed rare-perk reward from data. (sources: CRITIC-B-013)
- [ ] **P-217** (high/M, story) Let run flags from board play add boss seat twists in data (for example, a helped witness means the boss starts at -2 HP). (sources: CRITIC-B-051)
- [ ] **P-218** (medium/M, story) Set run flags at mid-chapter story stops from board actions or existing nightBook flags, for the boss setup to read. (sources: CRITIC-B-050; continuity: no new in-scene choices, since those would need new script)
- [ ] **P-219** (medium/S, story) Pick a carbon from opponents the player lost to in this chapter, through the existing eligibility filter. (sources: CRITIC-B-057; continuity: juniors and carbons.neverFighters stay excluded, and carbons.presentation is kept)
- [ ] **P-220** (high/M, story) Let collected Corkboard exhibits weaken one of Clipwell's phases at the finale, as a reward only. (sources: CRITIC-B-053; continuity: missing exhibits never add phases, and side testimonies never gate the finale)
- [ ] **P-221** (medium/S, story) Keep Clipwell's contextual mini-boss staging under D-03 and deepen his phases rather than restaging him as final-boss. (sources: CRITIC-B-015; continuity: restaging needs an owner decision, see above)
- [ ] **P-222** (medium/M, story) Propose 2-3 coda slots for the writers that use texture lines only, keyed to flags and exhibits rather than side arcs. (sources: CRITIC-B-054; continuity: new codas are script, and side testimony must never gate a reveal)
- [ ] **P-223** (medium/S, story) Add a boss portrait chip and a threat line from data ("Master · 3 phases") to chapter cards. (sources: CRITIC-A-041; continuity: before the Renewal Hearing, the finale card shows a "D.C." memo chip instead of Clipwell's portrait)
- [ ] **P-224** (high/M, story) Reveal the receipt in sequence (reward, world change, keepsake, next up), each with a Continue button and no animation under reduced motion. (sources: CRITIC-A-027)
- [ ] **P-225** (high/M, story) Offer "Retry from the gate", which keeps board progress for an in-run cost, alongside the free full restart. (sources: CRITIC-A-028; continuity: the cost is Receipts or a reroll only, never Merit, Tickets or anything paid)
- [ ] **P-226** (medium/S, story) Lead the loss screen with the torn page as a taped artifact, followed by one concrete tip from the run. (sources: CRITIC-A-030)

## I. Corporate Ladder identity

- [ ] **P-227** (high/M, ladder) Deal each floor's stop order from a seeded per-floor pool in field-test.json, keeping the infirmary-before-boss bookends fixed. (sources: CRITIC-A-064, CRITIC-B-062)
- [ ] **P-228** (high/M, ladder) Give floor bosses the shared generic phased-encounter contract and reuse Story's VS splash and phase banners. (sources: CRITIC-A-065, CRITIC-B-067)
- [ ] **P-229** (high/M, ladder) Give each floor a house rule or seat twist in data (for example, Server Room: Overheat). (sources: CRITIC-B-094)
- [ ] **P-230** (high/M, ladder) Give each fighter a tag-based personnel quirk in data (a starting boon, equipment or an event bias), never read by ID. (sources: CRITIC-A-084, CRITIC-B-077)
- [ ] **P-231** (medium/L, ladder) Move the dice module to engine/run and use one keep-one corridor roll on half floors to set the stop, keeping floors dice-free and the Ladder's own map identity. (sources: CRITIC-A-066, CRITIC-B-063, EXPERIENCE-039; continuity: no Story board on half floors)
- [ ] **P-232** (high/M, ladder) Add floor-level forks (elevator or stairs) and an occasional three-way fork with risk labelled by tags. (sources: CRITIC-B-064)
- [ ] **P-233** (high/S, ladder) Add a "Floor cleared" summary card (HP, deck changes, Petty Cash) at the end of each floor as a save-and-quit point. (sources: CRITIC-A-067)
- [ ] **P-234** (high/M, ladder) Add a data-defined 3-floor Short Shift start, suggested to new players as an Orientation Climb that files a normal commendation. (sources: CRITIC-B-092, MOBILE-035)
- [ ] **P-235** (high/S, ladder) Smooth the opponent HP curve across floors and check it with ladder:measure. (sources: CRITIC-B-065)
- [ ] **P-236** (low/S, ladder) Raise opponent HP by 1 per bout within a floor, so the floor's last bout leads into the boss. (sources: CRITIC-B-105)
- [ ] **P-237** (high/S, ladder) Show a boss dossier card (case, modifiers, prize) at the infirmary stop, so the rest choice is informed. (sources: CRITIC-A-090)
- [ ] **P-238** (medium/S, ladder) Write 2-3 Boss Cases per floor theme, starting at floor 2. (sources: CRITIC-B-068)
- [ ] **P-239** (medium/S, ladder) Tape the elite twist slip onto the elite stop on the map and repeat it in "Before the bell". (sources: CRITIC-A-091)
- [ ] **P-240** (medium/S, ladder) Deal 3 Infirmary choices per floor from a larger seeded pool that always includes a heal, with stretching worth +2 max HP and tidying able to shred any card. (sources: CRITIC-A-103, CRITIC-B-070)
- [ ] **P-241** (high/S, ladder) Preselect the last fighter used with a big "Clock in as X" button, and flag a recommended starter from data tags on the first run. (sources: CRITIC-A-082)
- [ ] **P-242** (high/S, ladder) Show a taped Floor 1 briefing (HP carries between stops, Spare Uniform, floor heals) that can be dismissed for good. (sources: CRITIC-A-104)
- [ ] **P-243** (medium/S, ladder) Show "+3 Max HP from References (3/5)" with the vouching fighters' avatars at pick time. (sources: CRITIC-A-083)
- [ ] **P-244** (medium/S, ladder) Let each Reference also unlock a boon or event into the pool, on top of its max HP. (sources: CRITIC-B-078; continuity: canon says References add max HP, so the HP stays)
- [ ] **P-245** (medium/M, ladder) Staff the grudge rival as a cross-run nemesis drawn from Former Employees or your last temp, with a running tally, seeded and data-driven. (sources: CRITIC-A-085, CRITIC-B-086; continuity: the rival still pays no Merit and has no Timesheet charge)
- [ ] **P-246** (medium/S, ladder) Pay a Petty Cash bounty and a stamp for beating a ghost, and let ghosts carry their last boons. (sources: CRITIC-B-087; continuity: the stamp goes through the reward door and the Petty Cash stays inside the run)
- [ ] **P-247** (medium/S, ladder) Replace the grudge explainer paragraph with three chips: "Pays cash + reward", "No Merit", "Loss: limp on at 25% HP". (sources: CRITIC-A-073)
- [ ] **P-248** (medium/S, ladder) When no Spare Uniform is left, mark the HP bar with a persistent ember "LAST LIFE" tag. (sources: CRITIC-A-094)
- [ ] **P-249** (high/S, ladder) Lead the lost-run verdict with the floor reached against the personal best, the knockout card and the best card played. (sources: CRITIC-A-075)
- [ ] **P-250** (medium/M, ladder) Add an HP sparkline, cards added and shredded, an MVP card and the floor reached to the run report, in both themes. (sources: CRITIC-A-095)
- [ ] **P-251** (low/S, ladder) Add more ending lines keyed by fighter tags, grade, rival and floors cleared by hand, chosen by data. (sources: CRITIC-A-077, CRITIC-B-091; continuity: the copy comes from the copy-sheet lane)
- [ ] **P-252** (medium/S, ladder) Replace two of the repeated "+HP to opponents" grades with distinct burdens (fewer offers, a dearer merchant, an extra elite, a starting Write-up). (sources: CRITIC-B-080)
- [ ] **P-253** (medium/M, ladder) Give each Pay Grade a per-fighter stamp and a grade-only event slice, paid through fileResult. (sources: CRITIC-B-081)
- [ ] **P-254** (low/S, ladder) Turn the zeroed anti-snowball knob into a Pay Grade burden, or remove it as dead data. (sources: CRITIC-B-079)
- [ ] **P-255** (medium/M, ladder) Add a Roster Pass with one stamp per fighter for Floor 3, Floor 6 and a full climb, and a set chest for each completed row. (sources: MOBILE-018)
- [ ] **P-256** (medium/M, ladder) Show a Closed Cases album per fighter, with a one-time chest for closing every Temp Agency file. (sources: MOBILE-019)
- [ ] **P-257** (medium/M, ladder) Add a Bulletin Climb start that applies this week's Incident and tracks a personal best per fighter per week, with no leaderboard. (sources: MOBILE-016)
- [ ] **P-258** (medium/M, ladder) Add an Audit Week twist in which the ISO week's Regional Manager staffs the Executive Floor boss, paid only through normal run filing. (sources: MOBILE-034)
- [ ] **P-259** (medium/L, ladder) Add a seeded run "case" with Corkboard-style clues that pay off at the Executive Floor boss. (sources: CRITIC-B-096)
- [ ] **P-260** (medium/L, ladder) Run the Temp contract on the floor map, with the draft replacing the boons. (sources: CRITIC-B-088)

## J. Bugs & polish

- [ ] **P-261** (high/S, story) Fix the boss-easier-than-fights inversion in Acts III, V and VI, set every boss difficulty explicitly, and have package-check fail any chapter whose boss is easier than its fights or has no difficulty. (sources: CRITIC-B-009, CRITIC-B-010, CRITIC-B-012; continuity: fix it in the generator inputs, never by hand-editing chapter.json)
- [ ] **P-262** (medium/S, ladder) Make bossHpBonus rise monotonically across floors and add a content check for it. (sources: CRITIC-B-066)
- [ ] **P-263** (low/M, story) When the odds worker fails, fall back to a seeded cached "rough odds" estimate or hide Quick-file. (sources: CRITIC-A-022)
- [ ] **P-264** (medium/S, story) Add one polite live region per screen that announces each landing (tile, consequence, HP after) and each keep, wheel and pay result in one sentence, never suppressed under reduced motion. (sources: CRITIC-A-035, EXPERIENCE-041)
- [ ] **P-265** (medium/S, both) Add a check that every @keyframes in app/story and app/ladder has a reduced-motion override and every new color is a semantic token defined in both themes. (sources: CRITIC-A-062, CRITIC-A-108)
- [ ] **P-266** (low/S, story) Replace "Front Desk" in the keyboard hint with the board's start tile label, or "the start". (sources: CRITIC-A-036)
- [ ] **P-267** (low/S, both) Add one-line subtitles to the Night Shift, Pay Grades and the Temp Agency saying what each is, what it pays and costs, and when it unlocks. (sources: CRITIC-A-046, CRITIC-A-097)
- [ ] **P-268** (medium/M, story) Make Story jargon (Carbon, Witness, Torn page, Keepsake, Desk Item, Quick-file, Receipts, Gold Stars) into tappable chips that open Field Manual entries in a focus-trapped modal. (sources: CRITIC-A-047)
- [ ] **P-269** (low/S, ladder) Replace "press again to abandon" with a focus-trapped confirm modal (Escape cancels) showing the floor, cash and cards that would be lost. (sources: CRITIC-A-100)
- [ ] **P-270** (low/S, ladder) Cut the Spare Uniform message down to one short line. (sources: CRITIC-A-107; continuity: the copy-sheet lane writes the wording)

## Appendix

### Count per section

| Section | Lines | Source ids |
|---|---|---|
| A Payouts & economy | 27 | 31 |
| B Retention & daily loop | 29 | 34 |
| C Visual effects & sprites | 45 | 59 |
| D Board, dice & map | 28 | 39 |
| E Autoplay & handoff | 14 | 21 |
| F Layout & controls (mobile) | 9 | 12 |
| G Events, items & curses | 49 | 57 |
| H Story structure & pacing | 25 | 30 |
| I Corporate Ladder identity | 34 | 43 |
| J Bugs & polish | 10 | 15 |
| **Total** | **270** | **341** |

All 341 continuity-checked proposals appear on a line above. Adjusted items carry their continuity note inside the sources bracket.

### Rejected

- **CRITIC-A-008**: package-check and the ladder-events README require a free Walk away, and taxing the decline punishes the player; P-161 strengthens the other options instead.
- **CRITIC-B-048**: key vs side placement and act assignment are canon (24 key, 17 side, BIBLE §4.4), so rebalancing would mean reclassifying testimonies.
## OWNER RULING (Dec 13): approve all; Claude decides the open calls
- Pay table: as proposed in P-001 (Story first clear ~850/h, replay ~400/h, Ladder ~880, watched Auto <= 60% of hand); quick-file share 0.4; replays capped weekly so they never beat the Ladder.
- Clipwell: keep D-03 contextual mini-boss, deepen phases.
- No roll/energy cap; daily Lucky Die bonus instead.
- Attrition: Ladder full heal becomes opt-in burden; Story rests capped at 2 per board (Dinner always heals).
- Ladder DICE: yes. One keep-one corridor roll on half floors plus dice-tray gambles (owner leans yes; Claude final = yes).
- Notifications: YES (owner). App badge (P-037) + opt-in reminders + NEW owner item: in-app notification DOTS on any mode/tab with something still to do today (Daily Bout, Job Board, Quarterly, Night Shift, Building Notice climb, Story Lucky Die, etc.).
- Loss softeners and References: modest defaults per the sheet; References stay canon max HP (+ optional boon later).
