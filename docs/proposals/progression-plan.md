# Progression plan: offline rewards, auto-continue, fighter Grades, signature moves, and fights that stay a fight

**For:** Tommy (the owner), and the teams that will build it (task #99).
**Date:** Dec 11 2026. **Status:** a plan to approve. Nothing is built. No repository was changed.
**Merges:** `research.md` (precedents and sources), `design-farming.md` (offline and auto-continue),
`design-belts.md` (fighter ranks and signature moves) and `design-challenge.md` (difficulty, with measurements), all in
this folder. Where the four disagreed, this plan picks one answer and says why. Appendix A is a critic's pass on this
plan; its fixes are already written into the sections above it and marked **(A#n)**.
**Companion:** `chatgpt-signature-moves.md`, the ready brief for ChatGPT to write each fighter's Signature Super and
Signature Guard.

---

## 1. For Tommy, in plain English

### What changes for a player

1. **Your fighters keep training while you're away.** Before you close the game you can pick a fighter to drill. While
   you're out they spar a real bout about every four hours (up to six a day). When you come back a **"While you were
   out"** slip is waiting: each bout (watch any of them back), the Merit they earned, and progress toward their next
   rank. Tap Collect. Nothing is lost if you come back late. After a day it just stops filling, and the slip tells you
   when that will happen.
2. **Time away also banks Paid Time Off.** Your next bouts played by hand pay +50% Merit until the bank runs out. The
   bank holds three days, so playing every other day costs you nothing. It rewards coming back to *play*.
3. **Auto-continue on the Corporate Ladder.** A new button beside Auto-battle. You set a short list of **Standing
   Orders** once: how to fight (your Auto style), what to do between bouts (finds, Supply Closet, vending, Incidents)
   and when to stop (HP below your line, a Spare Uniform used, before a boss if you like, when a Grading opens). Then
   you watch the token climb and the bouts play in the reel with no button presses. Close the app and it picks up where
   it left off next time.
4. **One daily Timesheet for everything that plays without you.** Offline sparring, Ladder auto-battle,
   auto-continue and bouts you skip to the end all share one daily Merit allowance. Unused days roll over for up to
   three days, so there is no reason to log in every day. Playing by hand is never capped. When the Timesheet is full,
   auto-continue can **keep going unpaid** so you can still watch the run (A3).
5. **Each fighter gets a career rank: Grade I to Grade VIII.** Playing a fighter earns them **Seniority**. Enough
   Seniority opens their next **Grading**, a bout you fight by hand against an examiner, with a short brief ("Block two
   Attacks with your new guard, and win"). Retries are free. There is no fee, no cooldown and no lockout. Auto stops
   and waits when a Grading opens, but it never forces you to take it.
6. **What the Grades give: moves, a little strength, and looks.**
   - **Grade II: the fighter's Signature Guard** (your cover-up at 50 Momentum) and **Grade V: their Signature Super**
     (your super attack at 100 Momentum). Each is a real, named martial-arts technique written for that fighter.
   - **Grade III: +1 max HP.** **Grade VI: three more Specialties** (a first-Attack edge, a first-Defense edge or a
     first-round Speed edge). You equip one Specialty at a time and can switch between matches.
   - **Grade IV: Home Turf** (their own backdrop and a Personnel File chapter) and a title. **Grade VII: the foil
     fighter card.** **Grade VIII: Senior Partner**, a finishing flourish on their Super, and a Foil Sheet.
7. **Learned Combos stay exactly as they are.** You still draft them at Belt promotions and discover them with
   Breakthroughs. Only the super and the cover-up are learned through Grades.
8. **Overtime: harder runs if you want them.** On the Corporate Ladder, clear a run by hand and the next Overtime
   level opens. Each level adds one rule you can read ("Opponents +2 max HP"). Each level pays a little more every
   run, and the first clear of each level pays a one-time bounty. Standard difficulty stays as it is.
9. **Shared modes stay even.** No Grades, Gold Stars, signature moves or Overtime in the Daily Bout, Weekly Incident,
   Quarterly Review, Case Files, Kata Problems, the Fundamentals, Orientation Day or any match against a person.
   There, everyone uses the Standard Issue super and guard from the Printing 2.5 rules.

### My recommendation on each of your options

| Your idea | Recommendation | Why, in one line |
|---|---|---|
| Offline rewards | **Yes**: "While you were out" sparring reports **plus** Paid Time Off | The reports are the collect moment you asked for. PTO keeps the main reward in playing. |
| Auto-continue (Ladder farming) | **Yes**, with Standing Orders and stop conditions | Already 80% built: the one-tap auto-battle plays bouts, so what's missing is the choices between bouts. |
| Belt progression per fighter | **Yes, named Grades**, not Belts | "Belt" and "Belt Exam" are already printed rules inside every match. Grading is the real dojo word for a rank exam. |
| +1 HP | **Yes** (Grade III) | Measured at about +3 win-rate points, inside the fairness limit. |
| +1 ATK, +1 DEF, +1 SPD | **Not as flat stats. Yes as Specialties** (once-a-match edges) | Measured: +1 ATK is worth +27 to +30 points, DEF +28 to +31, SPD +20 to +23. One copy of your list wins **96-98% of duels**. The limit is +3.5. |
| Foil card art | **Yes** (Grade VII) | Pure look, no balance cost. |
| A signature move | **Yes**: Signature Guard at Grade II, Signature Super at Grade V | This is your "combos learned by training", applied to the super and cover-up as you said. |
| Combos that fit each fighter's style | **Yes, through schools then named moves** | Four schools (Hard Style, Iron Shell, Footwork, All-Round) ship first, then each fighter's own move, five fighters at a time. |
| Scale to the team | **Only as a visible suggestion** ("Your team is Grade 12 in total; most teams like this play Overtime II") | Measured: raising enemy HP or skill can't cancel stat growth. Only giving enemies the same +1s does, and then your progress does nothing. That is what players hated in Oblivion. |
| Opt-in heat | **Yes, as Overtime** (8 levels, I-IV first) | The best-loved answer in every game we looked at. |
| Belt-gated stages | **No locks. "Recommended: Grade III" signs instead** | Diablo IV added rank gates and then removed them. |
| Not all raw stats | **Yes, this is the core** | The numbers force it anyway. |
| Drill before you leave | **Yes**: pick a fighter. Their offline bouts earn Merit and Seniority. | A technique's Power is what a Gold Star buys. Offline time shouldn't print it for free. |
| Combo discovery from auto | **Yes, as Field Notes**: Auto "spots" a Combo, and your next hand-played Belt draft with that fighter offers it | A free unlock from Auto would skip the Breakthrough and the rule that progress counts only what you played. |
| Stance (High/Middle/Low) | **Yes**, as an Auto setting. Enemy weak zones later, as a new rule you approve. | Zones already exist in the bots. |
| Daily Location | **Yes**: a shared "Location of the Day" bout, the Daily Bout's opening Location, and (switchable) the opening Location in your own matches | Everyone gets the same table that day. Each Location passes a fairness check first. |
| Tag Team swap rules | **Yes**, four presets | Small and testable. |
| Rival ghosts | **Yes, later**: Rival stops on the Ladder, on an even table, starting with house ghosts | Needs accounts for real players' runs. House ghosts work offline. |

### The decisions only you can make (details in section 9)

1. **The stat question.** Grades with +1 HP and Specialties, inside a measured limit, or something stronger? (We
   recommend the limit.)
2. **How "learned" the super and cover-up are.** Everyone has a basic Standard Issue version, and Grading teaches the
   fighter's own named version (recommended). Or nobody has one until it's learned, which breaks the fairness limit.
3. **The Timesheet size.** Keep 750 a day for now. Once the new level curve lands, size it so farming adds at most
   about half again to a casual player's pace (about 350 at today's pay). At 750, farming roughly doubles your pace,
   and on the new curve that makes farming feel mandatory.
4. **Moving the Corporate Ladder to the Second Printing.** Signature moves need Momentum, which only the Second Printing
   has. Today the Ladder deals the First Printing, so your Grade V Super would never show up in the mode you farm (A10).

---

## 2. The words (no collisions)

| Word | Meaning | Not to be confused with |
|---|---|---|
| **Grade** (I-VIII) | A fighter's career rank. It stays. | **Belt** (in-match rank, resets every match; Black Belt wins the match) |
| **Grading** | The hand-played exam for the next Grade | **Belt Exam** (in-match task), **exam** (the Fundamentals' event kind) |
| **Seniority** | Points that open Gradings, earned by playing that fighter | Seals (Personnel mastery), stamps (cards), Gold Stars |
| **Specialty** | The one small strength a graded fighter equips (Grade III+) | **Drill** (offline training, below) |
| **Signature Guard / Signature Super** | A fighter's own version of the Printing 2.5 Momentum guard and super | **Standard Issue** (the basic version everyone has); **Cover Up** (a starter Defense card, so the Momentum guard needs another rules term; working name **Full Guard**) |
| **Drill** | The fighter you leave training while you're away | Specialty |
| **Sparring report** | One offline bout, played by the engine from a seed | |
| **Paid Time Off (PTO)** | A bonus that builds while you're away and is spent on hand-played Merit | |
| **Timesheet** | The one daily allowance for unattended Merit and Seniority | |
| **Standing Orders** | Choices set in advance for between-bout stops and when to stop | Same word as postcards and Story Mode v2, same meaning |
| **Auto-continue** | The Ladder playing stop after stop on Standing Orders | Auto (one bout) |
| **Overtime** (I-VIII) | Opt-in harder Ladder runs | Not "Heat" or "Ascension" (other games' words) |
| **Field Notes** | Per-fighter page: Combos spotted on Auto, confirmed by hand; Rivals beaten | |
| **Home Turf** | The fighter's backdrop and file chapter (Grade IV) | |

One line of copy wherever Belts and Grades appear together: **"Belts are earned in a match and reset after it.
Grades are your fighter's career and stay."** Grades show as brass chevrons ("Grade IV"), never in belt colours.

---

## 3. The merged system

### 3.1 How it fits together

```
 hand play ───────────────┐ (uncapped Merit, full Seniority, PTO spends here)
 mat Auto, watched ───────┤ (75% + 25% × own-turn share, uncapped)
                          ├──► Merit ──► Clearance Level (the reworked ~100-hour curve)
 Ladder auto-battle ──┐   │
 auto-continue ───────┼──► TIMESHEET (one daily allowance, 3-day carry) ──► Merit and Seniority
 offline sparring ────┤        (full: auto-continue may keep going unpaid)
 unwatched Auto turns ┘
                          └──► Seniority (per fighter) ──► Grading opens ──► hand-played bout ──► Grade
                                                                                    │
           Grade II Signature Guard · III +1 HP · IV Home Turf · V Signature Super ◄─┘
           VI more Specialties · VII foil fighter · VIII Senior Partner

 Overtime (opt-in, Ladder) ◄── opened by hand clears ── takes back the power Grades and Gold Stars add
 Shared modes ── even table: Standard Issue moves, no Grades, no Gold Stars, no Overtime
```

### 3.2 Offline: sparring reports, the Drill and Paid Time Off

- **Sparring reports.** One every **4 hours** of wall-clock time, up to **6** (a 24-hour window). Each one is a real
  seeded Quick Duel (`away:<assignmentId>:<n>`) that the engine plays when you collect, in a worker. Your drilled
  fighter (or the last fighter you played) is on Auto in your default style against a sparring partner at Certified:
  a Personnel ally or mentor, otherwise a seeded fighter, and later the four examiners. Every report replays exactly
  in the bout reel.
- **Pay.** At the unattended rate (section 3.4), from the Timesheet, and **at most one third of the day's allowance**.
  At today's numbers that's about 45 Merit a report, about 250 for a full day. Each report also gives **one third of a
  hand bout's Seniority** to the drilled fighter, again within the Timesheet.
- **The Drill** is just the fighter, picked in "Before you go" (Field Agent menu → Training, or a link on the slip).
  A drilled fighter is never locked. You can still play them. Owner's "technique Speed or Power": not recommended,
  because a technique's Power is a Gold Star refinement (+2.1 to +3.5 points). If wanted, the safe version is a
  cosmetic "Drilled" stamp ladder on one card (question 9.12).
- **Never paid offline:** Booster Tickets, Ticket Stubs, card stamps, Gold Stars, Grading passes, Personnel Seals,
  Overtime openings or bounties.
- **Paid Time Off.** Builds 10 an hour up to **720** (three days). Each hand-played Merit line pays **+50%** until
  the bank is spent, scaled by the share of turns you played yourself. It doesn't go on the Timesheet, because only
  hand play spends it, so it can't be farmed by doing nothing. It never decays. When the bank is full, Home says so
  once.
- **Clock honesty.** Time accrues from `clamp(now − lastAccrual, 0, window)`. If the clock is set back, nothing accrues
  and the baseline resets. Setting it forward gains at most one window and one Timesheet carry, single-player only.
  Cloud sync can stamp server time.

### 3.3 Auto-continue on the Corporate Ladder

- **Offered** on any Ladder bout stop, beside Fight it yourself and Auto-battle. **Unlock rule (the Arknights idea):**
  auto-continue runs only through floors this fighter has reached in a run they fought at least half of by hand
  (`handFloor`; existing records are grandfathered). New ground stops the chain and hands it back. That limits
  *automation*, never content. One-tap auto-battle stays available everywhere, as today.
- **Standing Orders**, at most eight rows, each read from data (never a card or fighter ID):

  | Stop | Orders (default first) |
  |---|---|
  | Bout, elite, boss | Fight on Auto in my style (+ Stance, + Swap rule, + Momentum use) |
  | Lucky find | Heal first below my line, else what my style likes / Max HP first / Cards first |
  | Supply Closet | Buy what my style would buy / Skip |
  | Vending (4 HP) | Only above 60% HP / Never |
  | Office Incident | Play it safe (best worst-case HP) / Gamble above my line / Stop and ask me |
  | Infirmary | Always rest |
  | Reroll | Keep it for me / Use when nothing scores above 0 |
  | Shredder | Remove the weakest starter card by my style's score |

- **Stops** (shown before you start): run over; new ground; Timesheet full (offer **Keep going unpaid** (A3) or Keep it
  for later); a choice the orders cannot answer; HP below the line (default 40%); a Spare Uniform used (on); before a
  floor boss (off); before an elite (off); **a Grading opens** (default: at the end of this floor; also at once, end of
  run, or never, with a badge waiting); a rare find (off); an Overtime run lost.
- **Views:** **Watch** (token travels, one log line per choice, bouts in the reel at 2×; with task #98 it becomes the
  floating reel) and **Brief** (one line per bout). Leaving the app stops the loop where it froze and resumes from the
  saved run on the next open.
- **Take over:** "Fight this one myself" on the next bout. Taking over in the reel stops the chain and queues the bout
  from its first bell. A bout you take over is paid by the 75-100% split and counts as fought yourself.
- **Determinism:** orders are copied onto the run. Every automatic choice is a pure function of `(run, orders)` and is
  logged with its stop index. A run on orders equals the same choices made by hand (tested on 200 seeds).
- **Run Report:** floors, bouts (each with Watch), finds, Merit (the Timesheet line), the commendation, Department
  references, Seniority, and **Run it back** (after a hand pass, with room on the Timesheet).
- **Elsewhere:** Story Mode v2 already plans Standing Orders and Quick-file on the same allowance, so it uses the same
  words and the Timesheet. Quick Duel, Play formats, Boss Blitz, Case Files and Personnel sparring play one bout at a
  time on Auto, as built. Shared modes are never auto-continued.

### 3.4 The Timesheet (one allowance, one rate)

- **Rule:** Merit and Seniority earned *without the player making the decisions* are charged to the Timesheet. Hand
  decisions are never capped.
- **Sources:** Ladder one-tap auto-battle, auto-continue, Story Quick-file and Standing Orders, offline reports, **Auto
  turns finished unwatched** (Skip to result, a hidden tab, "Hand it to Auto and go", a relaunch), Job Board dispatch
  (owner call). Watched Auto on the mat is not charged, because watching takes as long as playing.
- **Why unwatched turns:** today Rematch → Auto → Skip pays 75% uncapped in a few seconds a bout. That's several times
  hand play per hour (an estimate from the tap count; to be measured in M2). Honest players who hand a bout to Auto
  now and then will never notice.
- **One rate (recommended):** every fully automatic bout pays **75%** (the mat's rule, decision 249) with no bonuses.
  The Timesheet is the only brake, so the rate only decides how fast it fills. If you prefer to keep the Ladder at 60%,
  nothing else changes.
- **Size:** one number in data, `earnRules.timesheet.dailyMerit`. Ship at **750** (decision 209, no cut today).
  **Re-size when the level curve lands** by the 1.5× test (section 4.2), in hand-minutes so it survives later pay
  changes. **Carry-over 3 days.** Offline reports take at most a third.
- **Shown** as a brass meter, "Timesheet 310 / 750 today (+2 days banked)", in the Ladder header, the Standing
  Orders sheet, the "While you were out" slip and the payroll. Never green.

### 3.5 Grades and Gradings

**Seniority** = 4 × matches + 6 × wins with that fighter (data). It's **computed from the existing Personnel record**,
so every career is grandfathered with no migration, plus a stored `drillSeniority` from offline and unattended bouts.
Every finished paying match counts, shared modes included, because Seniority is progress, not power. A partly-Auto
bout counts at its Merit share. Unattended Seniority counts only while the Timesheet has room.

**Thresholds** (about 7 Seniority a match at a 50-60% win rate):

| Grade | Seniority | ≈ matches | Grading (examiner, bot) | Brief | Reward | Kind |
|---|---|---|---|---|---|---|
| I Hired | 0 | 0 | none | | Grading record opens | |
| II | 20 | ~3 | Guard Demonstration (Dummy, Student, 18 HP) | Wholly Block 2 Attacks with your Signature Guard (on provisional licence), and win | **Signature Guard** | Move |
| III | 60 | ~8 | Conditioning Review (Alice, Student, 22 HP) | Win with 13 HP or more | **Specialty slot: Conditioning, +1 max HP** | Strength |
| IV | 120 | ~16 | Field Demonstration (Bob, Certified, 25 HP) | Reach Blue Belt, and win | **Home Turf** + title "Grade IV ___" | Look |
| V | 200 | ~27 | Finisher Assessment (Formless, Certified, 25 HP) | Land your Signature Super (provisional), and win | **Signature Super** | Move |
| VI | 320 | ~43 | Stress Test (a boss stage, data pick) | Win | **Three more Specialties** (equip one at a time) + title "Specialist" | Choice |
| VII | 480 | ~64 | Peer Review (your own fighter, Standard Issue, Master, Combo-hunter) | Use both signature moves, and win | **Foil fighter card** and foil Personnel cover | Look |
| VIII | 700 | ~95 | Final Grading (a phased Second Printing boss) | Land your Signature Super, and win (A6) | Title "Senior Partner ___", Super flourish (K.O. panel + named callout), **1 Foil Sheet** | Look |

**Gradings rules.**

- **Hand-played only.** Event kind `grading`, `auto: false`, beside `kata`, `exam` and `orientation`. There's no Auto
  button, no hand-off and no background finish. If the app closes, the Grading is kept for later and never abandoned
  for you.
- **To pass:** win and complete the brief. The brief is shown first, pinned on the mat, and checked from the match log
  against a closed list (`win`, `hpAtLeast`, `beltReached`, `signatureGuardWhollyBlocked`, `signatureSuperLanded`,
  `usedBoth`). Anything else is refused at load.
- **Free retries, no cooldown, no lockout.** A loss pays its normal Merit and Seniority and says what was missed.
- **Difficulty targets (data, tuned with the fighter's own Grade-N kit on):** Grades II-V at **75-80%** for a solid
  player (decision 224's Fundamentals band); Grades VI-VIII at **60-70%** (A6). The Care Package assist is allowed at
  II-IV and recorded only on the result.
- **Order (A8):** Gradings are taken in order, **except the two Move Gradings (II, V)**. They open at their threshold
  but never block the others. So if Printing 2.5 is late, or you play the First Printing, Grades III, IV, VI, VII and
  VIII still progress, and the moves are taken whenever they exist. A veteran with several open Gradings sees **one
  quiet badge and a list** on the Grading tab, never a queue of pop-ups (A4).
- **Fairness inside a Grading:** it's your own match against the computer, so your commendation, refinements and
  Grades apply. Overtime never applies to Gradings.

### 3.6 Specialties (the owner's four stats, made to fit)

You equip **one** Specialty at a time, switchable between matches. A match keeps what it started with, because the
choice is recorded in the table setup.

| Specialty | Owner's stat | Effect | Opens | Status |
|---|---|---|---|---|
| **Conditioning** | +1 HP | +1 max HP | Grade III | Measured: **+2.9 / +2.7** (= the shipped commendation) |
| **Opening Strike** | +1 ATK | Your first Attack each match gets +1 Attack Power | Grade VI | To probe; target ≤ +2.9 |
| **First Guard** | +1 DEF | Your first Defense each match gets +1 Guard | Grade VI | To probe; target ≤ +2.9 |
| **First Step** | +1 SPD | +1 Speed during the first round | Grade VI | To probe; target ≤ +2.9 |

**Rejected after measuring** (design-belts' first draft, which moved a Belt reward one Belt earlier): Early Power
**+6.4** (First Printing) / +3.7 (Second), Early Footwork **+8.0**, Early Stance **+0.0** (no duel changed, because
the reward arrived after most duels were decided), and the stack **+9.3**. The "one at a time" rule is what turns the
owner's list into *choice* rather than *stacking* (A11).

### 3.7 Signature moves (Printing 2.5; Learned Combos kept)

- **Standard Issue (Printing 2.5 rule, every fighter, every mode, Second Printing):** **Full Guard** (working name) for
  **50 Momentum**, a Reaction when your fighter is targeted that adds Guard to that strike; and a **Super** for **100
  Momentum** during your Yell, a high-Power Attack (the "significant damage"). The Printing 2.5 writers set the
  numbers and the guard's final name. These rules do not exist yet in any branch.
- **Signature (learned at Grades II and V):** replaces Standard Issue **for that fighter, in your own matches against
  the computer**. It costs the same Momentum, has the same base, adds **one rider** that changes *how* it plays
  (zone, a status, Focus, a draw, Flow) and never how hard it hits. Rider price: net ≤ **0.4 Focus** on the
  card-writing price list (a drawback may pay for a rider). Each is measured against Standard Issue: **target ≤ +0.5
  points, hard limit +1.0** (A11).
- **Learning by doing:** in a Move Grading the fighter has the move "on provisional licence" for that bout. Pass and
  it becomes permanent. Pass/fail ceremony: brass stamp, the technique's name in its own language and English.
- **The computer's fighters always use Standard Issue**, including your mirror in Grade VII.
- **Schools first, named moves after.** Each fighter gets an authored `school` field in data (the app reads it; the
  engine never does). Each school has one guard and one super, 8 texts. A fighter whose own move isn't written yet
  learns the school version. When their move is written it replaces the school version for free ("Gramma Uppercut
  has refined her Signature Super").

  | School | Suggested for | Guard technique idea | Super technique idea |
  |---|---|---|---|
  | Hard Style | ATK 4 (6 fighters) | rising block, *jōdan age-uke* | reverse punch, *gyaku-zuki* |
  | Iron Shell | DEF 4 (9) | cross-arm block, *jūji-uke* | block-and-counter (*sen no sen*) |
  | Footwork | Speed 4 (11) | body evasion, *tai sabaki* | spinning back kick, *ushiro mawashi geri* |
  | All-Round | 3/3/3 (15) | sweeping parry, *nagashi-uke* | combination ending in an elbow, *empi uchi* |

- **Learned Combos are unchanged** (decisions 226, 237 and the calm-offers fix: 1-of-3 draft at each Belt promotion,
  at most 2 known, Breakthrough on a Combo's pattern, one quiet Breakthrough a match, 100 Momentum).
- **Momentum crowding (a note for Printing 2.5):** Super 100, Combos 100 and Full Guard 50 share one meter that fills
  +25 per own Hit or Block. That's a real choice, but it will lower Combo use. **Acceptance check before Printing
  2.5 ships:** in the seeded Auto style report, Combo-hunter's Combo uses per match drop by no more than 25%, and every
  style still uses a Combo in at least half its matches (A9).
- **Auto:** one habit, `momentumUse: judged | super-first | guard-first | combos-first`, plus `guardFrom: <incoming
  power>`, set per style in `content/auto-styles.json`. Defaults keep today's bots unchanged until Printing 2.5.
- **First Printing tables have no Momentum,** so signature moves exist only on the Second Printing. Specialties work on
  both printings.

### 3.8 Overtime (opt-in difficulty)

- **Where:** the Corporate Ladder first. Later the Job Board's contracts and Story Mode v2 replays. Never Gradings, never
  shared modes.
- **Unlock (A2):** clearing level N **by hand** (at least half the bouts fought yourself) with **any** fighter opens
  N + 1 for every fighter. Each fighter keeps a record of their own highest clear, shown as brass stamps on their
  Personnel cover (a collection, not a gate). Losing costs nothing. Auto-continue can replay any opened level but can't
  open one.
- **Stacked and visible:** level N includes all lower levels. The start sheet lists every rule in force. The level is
  fixed for the run and recorded on it.
- **The levels** (each one rule, from levers already in data; ATK/DEF/SPD deliberately unused because one point of
  those outweighs all eight levels):

  | Level | Name | Rule added | Measured (single Ladder bouts, cumulative) |
  |---|---|---|---|
  | I | Unpaid Overtime | Opponents +2 max HP | −6.3 ±3.0 |
  | II | Late Shift | Opponents +2 more (+4) | −10.3 ±3.8 |
  | III | Hostile Takeover | Elites and floor bosses +4 more | estimate about −3 more |
  | IV | Crunch Time | Every bout one difficulty up | with II: −13.1 ±6.4 (−15 on floors 1-2) |
  | V | Skeleton Crew | No Spare Uniform | run-level, to measure |
  | VI | Budget Cuts | Infirmary heals 6, not 12 | run-level, to measure |
  | VII | Hiring Freeze | Finds and Supply Closet show 2 offers, not 3 | run-level, to measure |
  | VIII | Audit Season | A win heals a quarter of what you lost, not half | run-level, to measure |

- **Pay (A2, A12):** **+5% run Merit per level** (repeatable, so no level is ever "done"; +40% at VIII), and a one-time
  **account-wide bounty** for the first clear of each level: I-III 150 / 200 / 250 Merit; IV 300 + 1 Foil Sheet; V-VII
  350 / 400 / 450; VIII 500 + the "Overtime VIII" title. A fighter's own first clear of a level earns their brass stamp
  only. Unattended runs draw the repeatable share from the Timesheet. **No Gold Stars from Overtime**, because Gold
  Stars buy power and power shouldn't be the prize for difficulty.
- **"Scale to the team" as a suggestion:** where a team is brought (Tag Team vs the computer, multi-fighter Story
  chapters, a future team Ladder), the start sheet shows "Your team: Grade IV + VI + II = 12. Suggested: Overtime II.
  [Use it] [Stay on Standard]". It reads a published table in data (`suggestedOvertime`), is never applied silently,
  and never goes above what is opened. **The computer's fighters never get stats they do not print.**
- **Recommended Grades instead of gates:** each Ladder floor and Story act shows "Recommended: Grade III" from data.
  Grades may *open* optional extras (a fighter's Home Turf as a playable Location after it passes the fairness check),
  never the main path.

### 3.9 The owner's other ideas

- **Field Notes (combo discovery).** When Auto performs a Combo's pattern, the Combo is filed as **Spotted** on that
  fighter's Field Notes page ("Spotted on Auto 3×. Do it yourself to confirm."). In that fighter's next **hand-played**
  match against the computer, the first Belt draft deals one Spotted Combo into one of its three slots. That's a draft
  weight, not an extra offer: still 1 of 3, still at most 2 known, still one draft sheet. Performing it by hand marks it
  **Confirmed**: a collection mark, no power. Shared modes never read Field Notes. Engine: the recorded table option
  `learnedCombos.favoured: [catalogId]`. Without it, the draft is unchanged.
- **Stance** (Auto habit): Read the opening (default, today's `openZone`), High, Middle, Low. It prefers the stance zone
  unless another is at least 2 cover more open. **Weak zones** on Ladder floors (−1 DEF in one zone, a generic table
  option set from encounter data) are a later rule change for your approval.
- **Tag Team swap rules** (Auto habit `tagOut`): Below a third (default, exactly today's hard-coded rule), Below half,
  Hold the line, Keep the fastest in. The defaults reproduce today's bots, so fingerprints don't move.
- **Daily Location.** One eligible Second Printing Location a day (seeded from the day). It's used three ways:
  **Location of the Day**, a new shared bout (`location-day`, `shared: true`, Location pinned, Certified, its own
  board); the **Daily Bout's opening Location**; and the **opening Location in your own Second Printing matches**, with
  a remembered switch in Play → Rules. Scene Changes continue as usual. Eligibility comes from a seeded report: seat
  bias within ±3 points, no fighter shape moved more than ±6, and the Location runs in the engine.
- **Rival ghosts.** From floor 3, one stop per floor may be a **Rival**: another player's saved Ladder run kit
  (fighter, added and removed cards, Locker items, Auto style) at this floor's HP. It's played by the same policy as Mat
  Auto. It's an **even table** (no Grades, Gold Stars or signatures on either side), with a later labelled Veteran
  Rivals switch. **House ghosts** (generated by seeded bot runs, stored as data) come first. Account ghosts come after
  Supabase sync, opt-in, by agent number, size- and validity-checked. The win pays an elite reward and a Field Notes
  entry.

---

## 4. The numbers

### 4.1 What was measured (seeded, paired, the forge probe's method; fewer seeds than the forge's 2,000, so every number is re-run in M1)

| Change on one fighter | First Printing (450 seeds) | Second Printing (300) |
|---|---|---|
| +1 max HP | **+2.9** ±1.5 | **+2.7** ±1.8 (shipped measurement: +2.6 / +2.7) |
| +1 fighter ATK, all match | **+30.0** ±4.5 | **+27.3** ±5.8 |
| +1 fighter DEF | **+27.6** ±4.5 | **+30.7** ±5.6 |
| +1 fighter SPD | **+20.2** ±5.4 | **+22.7** ±6.2 |
| Owner's list once (+1 HP/ATK/DEF/SPD) | **+45.3** (96.4% wins) | **+46.3** (98.0%) |
| Owner's list once vs opponent +8 HP | +41.6 (92.7%) | |
| Owner's list once vs opponent Master | +45.6 (96.7%) | |
| Owner's list once vs opponent with the same +1s | **+2.0** (53.1%): the reward is erased | |

Corporate Ladder single bouts at full HP (your seat Master auto, 252 seeds): printed fighter **61.9%** (floors 1-2
80.6%, 3-5 57.4%, 6-7 50.0%, bosses 52.4%). +1 HP **+2.8**. Owner's list once **+35.3** (97.2%), which is still
96.4% with +8 opponent HP and every bout one difficulty up. One point of opponent HP is worth about 1.7-1.9 points. A
difficulty step bites only on the Student floors.

### 4.2 Economy defaults (all data)

| Setting | Default | In hand-minutes (HM ≈ 15 Merit) |
|---|---|---|
| Hand Merit per hour (12 Certified bouts, 55% wins) | ≈ 900 | 60 |
| Unattended rate | 75% (one rule; 60% if you keep the Ladder's) | |
| Timesheet | 750 / day now; re-size by the 1.5× test (≈ 350 at today's pay); 3-day carry | 50 → ≈ 23 |
| Offline share of Timesheet | ≤ ⅓ | |
| Sparring reports | 1 per 4 h, max 6 | ≈ 45 Merit each |
| PTO | 10/h, bank 720, +50% of hand Merit | up to 16 a day |
| Offline Seniority | ⅓ of a hand bout per report (≈ 2.3) | |
| Auto-continue HP stop | 40% | |

**Days to Clearance Level 30 on a 100-hour curve (≈ 6,000 HM), from design-farming §3.3:**

| Player | Timesheet 750 | Timesheet ≈ 350 |
|---|---|---|
| A. 30 min a day by hand (with PTO) | 133 days | 133 |
| A0. Same, without PTO (today) | 200 | 200 |
| C. A + collects + farms the Timesheet full | **63 (2.1× A)** | **88 (1.5× A)** |
| E. Collects + farms, never plays by hand | **120 (faster than A)** | 257 |
| F. 2 h a day by hand | 44 | 44 |

Reading it: at 750 a pure farmer outpaces a daily hand player, which makes farming mandatory. At about 350 it's a
bonus. **PTO is a curve change too:** the curve team must measure "100 hours" for a daily 30-minute player *with* PTO
on, or the curve silently becomes about 67 hours (A5).

### 4.3 Grades and the power budget

- **Grade stack** (equipped Specialty + both signature deltas, measured together, 4,000 seeds a printing) ≤ **+3.5**
  as a point estimate. Each signature alone ≤ +1.0 (target ≤ +0.5). Each Specialty ≤ +2.9.
- **Whole seat** (Field Commendation + at most one refined card + Grades) ≤ **+9.5**, enforced in
  `tests/career/fighter-upgrades.test.mjs`. Today's worst measured stack is +5.9 / +5.5. **Conditioning Specialty plus the
  Conditioning commendation** (+2 HP, about +6.4) is allowed inside the seat cap. It's the one stack that test watches
  most closely (A11).
- **Pace:** G8 needs about 95 matches with one fighter, about 12 hours by hand. A 30-minute-a-day player who sticks to
  one favourite reaches Grade VIII in about 3 weeks (with offline Seniority). Over the whole 100-hour curve a player
  takes about **3 to 8 fighters to Grade VIII**. All 45 is a long tail of several hundred hours, and optional (A7).

### 4.4 Healthy bands ("challenging" in numbers; Master-auto proxy)

| Where | Target | Today (printed) |
|---|---|---|
| Ladder Standard, floors 1-2 | 75-90% bout wins | 80.6% |
| Floors 3-5 | 55-70% | 57.4% |
| Floors 6-7 and bosses | 40-60% | 50.0% / 52.4% |
| Fully upgraded seat (≤ +9.5) on Standard, floors 6-7 | under 75% | the draft Grade stack (+7.9) gave 48.6% |
| Each Overtime level | −3 to −6 on the bouts it touches | I −6.3; II −4.0 more |
| Gradings II-V / VI-VIII | 75-80% / 60-70% | set per Grading in data |
| Shared modes | ≈ 50% by construction | |

A Grade stack and one Overtime level roughly cancel (+7.9 vs −6.3 measured with the old, larger stack). Overtime II
more than covers the full stack (−3.6 net).

---

## 5. How it fits what exists

### 5.1 Gold Stars (decision 248)

- **Gold Stars are the power you choose where to spend** (any fighter's commendation, or a refined card). **Grades are
  power you earn by playing that fighter.** They can't be bought, moved or skipped. Neither pays the other: no Gold
  Stars from Grades or Overtime. Grade VIII pays a Foil Sheet. Gold Stars keep coming from Clearance Levels
  8/12/16/22/26/30 and, later, Story Mode v2.
- **One budget, one switch:** both reach the engine as recorded `seatUpgrades` table options through one host function
  (`withUpgrades(activity, table, profile)`) that reads the Forge Five's `activities` / `excluded` lists. **"My
  upgrades" turns off Grades too.** A Grade counts only while it is backed by a filed Grading result id, as Gold Star
  spends count only while earned Stars cover them.

### 5.2 Auto battle (decision 249) and the Corporate Ladder

- Mat Auto keeps its 75% + 25% × own-turn rule, uncapped while watched. Only unwatched turns go on the Timesheet.
- Ladder one-tap auto-battle (60%, 750/day, decision 209) becomes a Timesheet source (rate per question 9.4). The run
  commendation is unchanged: scaled by bouts fought yourself, and tickets still need half the bouts fought yourself.
- Gradings join Kata, Fundamentals and Orientation as `auto: false`.
- New habits (`stance`, `tagOut`, `momentumUse`, `guardFrom`) go through `coachedPolicy` / `GAME_PLAN_HABITS` with
  defaults that keep today's fingerprints and Master digests.

### 5.3 The level curve rework (~100 hours to Level 30, quarter milestones, mode unlocks)

- The curve sees **Merit only**. Grades, Overtime stamps and Field Notes add no Clearance XP of their own. Their
  matches pay ordinary Merit. That keeps the curve team's model to one currency plus PTO and the Timesheet.
- **The curve team owns two inputs from this plan:** the Timesheet size (1.5× test) and PTO (measure the 100 hours with
  it on).
- **Suggested unlocks** (for `content/mode-unlocks.json`): "Before you go" training at Level 2; the Grading tab with
  Personnel; auto-continue with the Corporate Ladder (Level 4) once a fighter has a hand floor; Overtime after the first
  hand pass of the Ladder; Location of the Day with the Daily Bout. A quarter milestone could show a one-time
  "Department review" card of your highest Grades (cosmetic). It's optional.

### 5.4 Printing 2.5

- This plan **assumes** Printing 2.5 adds the Standard Issue Super (100) and Momentum guard (50) to the Second Printing
  in every mode. Grades only choose *which version* a fighter uses.
- **Asks of the Printing 2.5 writers:** a rules term for the guard that isn't "Cover Up" (a starter card); the base
  numbers; the Combo-crowding check (section 3.7); a decision on whether the Momentum action is shared once per
  controller cycle with Combos, like Learned Combos.
- **Learned Combos are kept** as they are. Only the draft weight from Field Notes touches them, and only in your own
  hand-played matches.

### 5.5 Engine, data and saves (one engine; rules in data; seeded RNG only; no ID branches)

| Piece | Where | Default without it |
|---|---|---|
| `seatUpgrades.grade: { specialty: effect, moves: { guard, super } }` | `engine/seat-upgrades.mjs`, `table-options.mjs` | deals as today (golden digests unchanged) |
| Specialty effects (`maxHp`, `firstAttackPower`, `firstDefenseGuard`, `firstRoundSpeed`) | generic effect kinds, closed list | |
| Signature = Standard Issue program + one rider from the effect-program vocabulary | `signature-moves.json` | a rider the vocabulary can't express is refused and rewritten, never given a resolver |
| Habits `stance`, `tagOut`, `momentumUse`, `guardFrom` | `engine/bots/difficulty.mjs` | today's bots |
| `openingLocation: { catalogId, pinned }` | `table-options.mjs`, Location deal | deals as today |
| `learnedCombos.favoured: [catalogId]` | `engine/combos/learned-combos.mjs` | draft as today |
| `zoneDefense` (weak zones, later, rule change) | canonical JSON + resolver | |
| Overtime, Standing Orders, Timesheet, PTO, reports | app modules, pure and headless: `app/timesheet.ts`, `app/career/away.ts`, `app/ladder/ladder-orders.ts`, `app/overtime.ts`, `app/grades.ts` | |

**Data files:** `content/packs.json` (`earnRules.timesheet`, `paidTimeOff`, `autoPlay`); `content/away.json`;
`content/field-test.json` (`autoContinue`, `recommendedGrade`, `rivalStops`); `content/auto-styles.json` (`stances`,
`swapRules`, momentum habits); `content/fighter-grades.json` (terms, Seniority, grades, specialties, `sizeLimit`,
`measured`, per-fighter `school`); `content/gradings.json`; `content/editions/second-printing/signature-moves.json`;
`content/overtime.json`; `content/daily-location.json`; `content/house-ghosts.json` (generated). Every option that
changes a match carries `measured` and **can't be dealt without it** (the `fighter-upgrades` rule).

**Saves** (through the storage adapter and manifest, decision 247, each with a migration test): new
`paper-fu-away-v1`, `paper-fu-grades-v1` (grade, passed result ids, attempts, specialty, `drillSeniority`),
`paper-fu-field-notes-v1`, `paper-fu-location-day-v1`. Optional fields on `paper-fu-career-v1` (Timesheet `carried`,
receipt `source`) and `paper-fu-field-test-v1` (run `orders`, `orderLog`, `autoContinue`, `overtime`; fighter
`handFloor`, Overtime stamps; account Overtime `opened` and `bounties`). Two devices: the merged ledger takes the
smaller carry bank. Seniority is never stored, only computed.

---

## 6. Fairness

1. **Shared modes stay even:** Daily Bout, Weekly Incident, Location of the Day, Quarterly Review, Case Files, Kata
   Problems, the Fundamentals, Orientation Day, friend, postcard and online duels. No Grades, Specialties, signature
   moves, Gold Stars, Overtime, Field Notes draft weight or Daily-Location opt-outs. Everyone uses Standard Issue. The
   fairness test walks every event kind, including the new `grading`, `away-report`, `location-day` and `rival`.
2. **Upgrades count only in your own matches against the computer**, and the computer's seats never carry them
   (mirror and Rival included). "My upgrades" turns all of them off.
3. **Earning is allowed everywhere** (Seniority in a Daily Bout), because it's progress, not power.
4. **Hand play is always worth more per minute of attention.** Tickets, stamps, Gold Stars, Grading passes, Overtime
   openings and bounties need hand play. Unattended income is bounded by the Timesheet.
5. **No dark patterns:** no energy timers, nothing sold, no ads, no streaks, no decay, no lockouts, no consumed
   attempts, no hidden scaling. Every cap is shown with when it fills. Nothing earned is ever taken away (a rewritten
   move swaps in; the Grade stays).
6. **Rivals and ghosts:** an even table by default. A bad ghost can only make a single-player bout harder.

---

## 7. Milestones (one sitting each)

Every milestone ends with `npm test`, `npm run build`, light **and** dark themes at phone (375/390), tablet and
desktop widths, keyboard focus and reduced motion checked, no accidental green (except the guard semantic), golden
digests unchanged for tables without the new options, and one commit. Engine changes keep the engine framework-free and
seeded.

| # | Milestone | Depends on | Acceptance checks |
|---|---|---|---|
| M1 | **Probe pass** (script only): literal ATK/DEF/SPD for the record; Specialties (Opening Strike, First Guard, First Step); Conditioning + commendation stack; Overtime I-IV single bouts at 2,000 seeds | none | +1 HP reproduces +2.6/+2.7 within margin; every number in `measured`; any Specialty over +2.9 is reworded or dropped |
| M2 | **Timesheet**: one ledger, sources on receipts, unwatched-turn charging, 3-day carry, brass meter and payroll line | none | Property test: unattended Merit/day ≤ allowance + carry; Rematch→Auto→Skip loop is bounded; old saves read as "no carry" |
| M3 | **Paid Time Off** | M2 | Bank fills and caps; spends only on hand lines, scaled by own-turn share; clock-back accrues nothing |
| M4 | **Standing Orders + auto-continue, Brief view**, stops, Run Report, `handFloor`, Keep going unpaid | M2 | 200 seeds: orders run equals the same choices by hand; every stop fires; Timesheet never exceeded; unpaid bouts pay 0 Merit and 0 Seniority |
| M5 | **Watch view** in the bout reel (then the floating reel, #98) | M4 | Reduced motion shows one line per step; live region polite; Stop moves focus to the stop card |
| M6 | **Offline sparring + "While you were out" + Before you go** (worker) | M2 | Six reports in under 12 s on a mid phone; each replays from its seed; ≤ ⅓ of the Timesheet; slip files itself if ignored |
| M7 | **Grades record + Grading tab**, cosmetic rewards only, Seniority computed from Personnel | none | Existing careers show correct Seniority with no migration; tab works in both themes at three widths; no table change |
| M8 | **Gradings III, IV, VI** (`grading` kind, brief checker, examiners), **Specialties** via `seatUpgrades` | M1, M7 | Fairness test walks `grading`; no Auto on Gradings; Grading win rates in band with the Grade-N kit; hand-edited Grade with no result id plays as Grade I |
| M9 | **Overtime I-IV** on the Ladder: start sheet, account-wide opening, per-fighter stamps, account bounties, +5%/level | M1 | Bounty filed once per run id; an unattended run never opens a level; unknown modifier refused; measured levels only |
| M10 | **Recommended Grade signs + suggested Overtime** | M8, M9 | Suggestion never applied silently, never above opened |
| M11 | **Swap rules** and **Stance** habits (weak zones not included) | none | Defaults keep fingerprints; each preset within [Balanced −15, +5]; stance lands ≥ +20 points more attacks in its zone |
| M12 | **Standard Issue moves + `momentumUse` habit** (*owned by Printing 2.5; listed as a dependency*) | Printing 2.5 rules approved | Combo-hunter Combo uses drop ≤ 25%; every style uses a Combo in ≥ 50% of matches |
| M13 | **School moves (8) + Gradings II and V** (provisional licence, pass ceremony) | M8, M12, ChatGPT school texts | Each school move ≤ +1.0 over Standard Issue; Grade stack ≤ +3.5; Move Gradings never block others |
| M14 | **Signature wave 1** (Auntie Parry, Gramma Uppercut, Disco Dojo Dan, Ink Fist) | M13, ChatGPT wave 1 | Each ≤ +1.0 (target ≤ +0.5), 4,000 seeds; refinement notice shown; no fighter-ID branch (grep test) |
| M15 | **Grade VII foil + mirror, Grade VIII finale and flourish** | M13, foil art pipeline | Mirror uses Standard Issue; VI-VIII Gradings at 60-70% |
| M16 | **Field Notes** | none | Draft weight only in own hand-played matches; still 1 of 3, at most 2 known, one sheet |
| M17 | **Daily Location** (table option, fairness report, Location of the Day, Daily Bout opening, own-match switch) | none | Same Location for every player that day; only eligible Locations; shared kind refuses upgrades |
| M18 | **Overtime V-VIII** after full-kit run simulation | M9 | Each level −3 to −6 on realistic runs |
| M19 | **Rival stops with house ghosts** | M4 | Even table both sides; ghosts validated; floor HP, not ghost HP |
| M20 | **Economy re-run** with the final curve; set the Timesheet; Job Board dispatch decision | curve team | `scripts/economy-sim.mjs`: farmer ≤ 1.5× non-farmer; attended Merit/min ≥ unattended for every player type |
| later | Account Rival ghosts (after Supabase sync review); weak zones (after rule approval); remaining signature waves of five | | |

---

## 8. Risks (short list; Appendix A has the critic's version)

- **Word drift:** Belt, Belt Exam, exam, Cover Up, Seal, Stamp, Star, Commendation, Diploma and Drill are all taken. Add
  glossary entries for every new word in the same commit that adds it (Field Manual, task #100).
- **Measurement load:** about 90 moves + 8 school moves + Specialties + stacks, about a day of probe time in waves. A
  move never ships unmeasured.
- **The bot proxy isn't a person:** bands are about shape. Adjust after playtests.
- **Phone compute:** reports and auto-continue run in a worker, with Brief view as the fallback.

---

## 9. Questions for the owner

**Needed before building Grades and the Timesheet:**

1. **Stats.** Accept Grades with +1 HP and once-a-match Specialties inside a measured limit (Grades ≤ +3.5, whole seat
   ≤ +9.5)? The alternative is a separate sandbox mode where both sides' stats climb. *Recommended: the limit.*
2. **Learning model.** A: everyone has Standard Issue moves, and Grading teaches the fighter's own named version. B:
   no super or guard until learned. *Recommended: A.* B makes the Grade V jump far bigger than the limit and forces
   enemy scaling.
3. **Names.** Grade / Grading / Seniority / Specialty / Overtime / Timesheet / Paid Time Off? And a rules name for the
   Momentum guard that isn't "Cover Up"?
4. **Timesheet and rate.** Ship at 750 and re-size with the curve by the 1.5× test (likely about 350 at today's pay)?
   One 75% rate for every fully automatic bout?
5. **Skipped bouts.** Charge Auto turns finished by Skip or in the background to the Timesheet, to close the
   Rematch-and-Skip loop?

**Needed before their milestones:**

6. **Offline shape.** Sparring reports *and* PTO (recommended), or only one?
7. **Overtime.** Eight levels (I-IV first), opened account-wide with per-fighter stamps, account-wide bounties, no Gold
   Stars?
8. **The Corporate Ladder on the Second Printing.** Move it, so signature moves appear where people farm? (A10)
9. **Daily Location** opening your own Second Printing matches by default, or only the Location of the Day and the
   Daily Bout?
10. **Field Notes** ("spotted on Auto, confirmed by hand") instead of Auto unlocking Combos?
11. **Default stops.** Stop before bosses by default? When a Grading opens: at once, end of floor (recommended) or end of
    run?
12. **Drill a technique?** Fighter-only drills (recommended), or a cosmetic "Drilled" stamp on one card as well?
13. **Job Board.** Drop the 15/30/60-minute dispatch wait, put dispatch on the Timesheet, and stop locking fighters?
14. **"A new zone"** in your belt rewards: is Home Turf (backdrop + file chapter, later a Location) what you meant?

---

## Appendix A. Critic's pass on this plan, and the fixes

I read the merged plan as a player on day 30, as a balance tester and as someone looking for borrowed designs. Each
finding names the fix. Every fix is already written into the sections above, where it's marked **(A#n)**.

### A.1 What would feel mandatory or grindy on day 30

| # | Finding | Fix (applied) |
|---|---|---|
| A1 | **Timesheet 750 on a 100-hour curve makes farming mandatory.** A farmer reaches Level 30 at 2.1× a hand player's pace, and a pure farmer beats a daily 30-minute player. On day 30 the "right" way to play is to leave auto-continue running. | Re-size by the 1.5× test once the curve lands (§3.4, §4.2, question 4). Ship at 750 so nothing is cut today. |
| A2 | **Per-fighter Overtime with per-fighter bounties became a 360-row checklist.** 8 levels × 45 fighters, with bounties of 2,600 Merit per fighter, is **117,000 Merit**, more than the whole new curve. Re-climbing I-VIII with every fighter is the "grind a level clean" complaint at forty-five times the scale. | Levels open **account-wide** from any hand clear. **Bounties are account-wide, once per level.** Per-fighter clears earn a brass stamp only (§3.8). A reason to raise more fighters still comes from Grades and signature moves. |
| A3 | **Auto-continue stops after floor 3-4 when the Timesheet fills**, about 12-14 won bouts. The owner's picture of watching it farm to the end of the run breaks halfway, every day. | **Keep going unpaid:** the run continues for its own sake (run progress, replays, references) with 0 Merit and 0 Seniority past the allowance (§3.3, M4). |
| A4 | **Grandfathered veterans and auto-farmers will have several Gradings open at once.** Badges like "5 Gradings waiting" are nag-ware, and the queue reads as homework. | One quiet badge, one list on the Grading tab, no counts on Home, no pop-ups. Seniority banks forever, so there's no pressure (§3.5). |
| A5 | **PTO (+50% on hand Merit) quietly shortens the 100-hour curve** to about 67 hours for a daily player. If the curve team then lengthens the curve to compensate, *skipping* PTO feels like a penalty, which is loss aversion by the back door. | The curve team measures "100 hours" with PTO on as the normal case (§4.2, §5.3). The PTO copy says "bonus", never "you're missing". |
| A6 | **The late Gradings were gates on the foil card.** Master-level mirror and boss bouts, plus "finish the boss *with* your Super" (a KO-by brief, decided by dice), is the Path of Exile "trial randomness" complaint. | Grades VI-VIII target **60-70%**. The Grade VIII brief is "land your Super, and win" (no KO-by). Free retries stay (§3.5). |
| A7 | **"0 / 45 Grade VIII" style counters** would turn a long tail into a chore list. | Progress is shown per fighter only. No roster-wide completion counter on Home or in the Personnel index (§4.3). |
| A8 | **Grades stalled until Printing 2.5 ships, and First Printing players could never pass Grade II**, which blocks every later Grade if Gradings are strictly in order. | Move Gradings (II, V) never block the others (§3.5). |

### A.2 What breaks balance

| # | Finding | Fix (applied) |
|---|---|---|
| A9 | **Momentum crowding** could make Learned Combos disappear in practice (Super and Combos both cost 100), which defeats "I don't want all replaced". | A hard acceptance check before Printing 2.5 ships: Combo-hunter's Combo uses drop ≤ 25%, and every style uses a Combo in ≥ 50% of matches (§3.7, M12). |
| A10 | **Signature moves need Momentum, which only the Second Printing has, but the Corporate Ladder deals the First Printing.** So the Grade V Super would never appear in the main farming mode. Players would grade a fighter and never see the reward where they spend their time. | Raised as owner question 8 (move the Ladder to the Second Printing, after its run content and bosses are dealt there, as decision 241 sequences). Until then, Specialties work on both printings, and the Grading tab says plainly where moves appear. |
| A11 | **The first budget didn't add up.** Conditioning (+2.9) plus a second stat drill plus two signatures at ≤ +1.0 each came to about +5 against a +3.5 Grade budget. Separately, Early Power and Early Footwork measured over the limit, and Early Stance did nothing. | **One Specialty equipped at a time** (the owner's four stats become a choice, not a stack). Signature target ≤ +0.5 (hard +1.0). The Grade stack is measured as a whole at 4,000 seeds. The Conditioning + Conditioning-commendation stack is named as the one the seat test watches (§3.6, §4.3). |
| A12 | **Overtime's +10% per level stacked with PTO's +50%** made hand play at Overtime VIII pay about 2.7× base per run, a fast lane that the curve doesn't model. | **+5% per level (max +40%).** Bounties are account-wide (A2). The economy sim (M20) includes Overtime players. |
| A13 | **Offline Seniority could open Gradings while the player is away**, so a returning player meets a Grading they're not ready for. | Seniority only *opens* a Grading. The Grading is hand-played and tuned with the fighter's own Grade-N kit. Unattended Seniority is ⅓ per report and on the Timesheet. |
| A14 | **Signature riders that pay off a fighter's printed ability** (Auntie Parry's Reversal) give the best identity and are the most likely to measure strong. | The ChatGPT brief asks for one rider in the closed vocabulary, net ≤ 0.4 Focus, with the arithmetic in `decision`. Every move is probed. Some will be trimmed, as Second Wind was. |
| A15 | **Weak zones** would change rules the Stance habit already exploits through "Read the opening". | Kept out of this plan's milestones. It's a separate rule change for the owner, in canonical JSON with a resolver. |

### A.3 What copies a specific game too closely

The *patterns* (rest bonus, stacked opt-in difficulty, auto-repeat of cleared content, rule lists for Auto, rank exams,
masters teaching moves) are genre conventions used by many games, and the research recommends them. The risk is
copying one game's **specific package, names or presentation**.

| # | Too close to | What we change |
|---|---|---|
| A16 | **Hades' Pact of Punishment**: stacked opt-in levels with a one-time bounty per weapon per level, which is exactly the per-fighter bounty table of the first draft | Account-wide bounties (A2), Paper-Fu run rules (Spare Uniforms, Infirmary, Supply Closet, win-heal) instead of a pick-your-conditions pact, and the office name Overtime. Not "Heat". |
| A17 | **Slay the Spire Ascension**: numbered, stacked, one-rule-per-level, per-character | Account-wide opening (A2). Levels are named office events, not bare numbers. Not "Ascension". |
| A18 | **WoW rested XP**: time away banks a bonus spent by play | A common pattern. We keep it, with our own name (Paid Time Off), on Merit not XP, with a 3-day bank and a payroll line. No sleeping-at-an-inn fiction. |
| A19 | **AFK Arena's AFK chest** on the main screen | No chest. The office "While you were out" message slip, reports you can watch as real bouts, and a ⅓ cap. No "fast rewards" button and nothing sold. |
| A20 | **Street Fighter 6 World Tour masters** teaching supers | Our moves are learned by a Grading against the game's own examiners, at a fixed Grade, as a sidegrade of a Standard Issue move. No bond meter and no mixing other masters' moves. |
| A21 | **Arknights auto-deploy** ("only what you cleared yourself") | A rule, not a presentation. We apply it per floor and per Overtime level with the Ladder's existing half-by-hand rule, and nothing is recorded and replayed. |
| A22 | **FFXII gambits** | Eight fixed rows of Standing Orders, no player-written conditions, no rule slots to unlock. |

### A.4 What the critic would still watch after launch

- A week of real play data on Timesheet use: if most players hit the cap daily, it is a chore. Lower friction (carry
  more days) before raising the cap.
- Grading retry counts per Grade: more than about four median attempts means the band is off.
- Combo use rate after Printing 2.5 (A9).
- Whether anyone switches Specialties. If nobody does, one of them is clearly best, and it should be reworded.
