# Printing 2.5: rules the owner may want to revisit

Status: **candidates for the owner** (Dec 11). Nothing here is built or decided. Card faces and art stay as they are;
Printing 2.5 is rules and errata only (`docs/archive/roadmap.md`, "Printing 2.5").

Owner (Dec 11): "I am already brainstorming a third printing, but mostly for game rules as I'm not 100% sold on some of
these yet... maybe printing 2.5?" And: "Should we use the momentum at 100 to do an 'super attack' (REAL martial arts
techniques here) that do significant damage? IF so, we should probably nerf the momentum gain rate. Maybe for 50
momentum we can do a 'cover up' style guard for a fairly substantial amount too?"

How to read this: each candidate gives the **current rule**, **why it exists**, and **options**. "Claude's lean" is a
recommendation, not a decision. Section 1 is the owner's Momentum idea, designed in full. Sections 2-8 list every
ruling Claude made on the owner's behalf in decisions 205-245 of `docs/owner-decisions.md`, plus the other rules those
decisions set, grouped by topic.

---

## For the owner, in plain English

**Your Momentum idea works, and the numbers say you are right to slow Momentum down.** Today a player earns 25
Momentum for every Hit they land and every Block they make. In seeded matches between computer players, almost every
player fills the meter to 100 by round 2 or 3 and earns far more than 100 in a match (see the table in 1.3). That was
fine while the only thing to buy was a Learned Combo, which most players do not have until their first Belt promotion.
A super that every fighter has from the first turn would fire two or three times a match at today's rate. That is not
a super.

**The proposal.** One meter, two marks:
- **At 50: a Cover Up guard** (working name **Full Guard**, so nobody mixes it up with the Cover Up starter card).
  Every fighter can spend 50 Momentum when a strike is coming at them, for a big all-zone guard
  (+3 Guard in any zone, once a round). The same for everyone, so it is easy to learn.
- **At 100: the fighter's Signature Technique.** Each of the 41 fighters (and the four Fundamentals examiners) gets one
  super attack named after a real martial-arts technique: Gramma Uppercut's *Gazelle Punch*, Whirlwind Wynn's *Tornado
  Kick*, El Pollo Rojo's *Hurricanrana*. It hits hard (built to take about a quarter of an average fighter's health)
  and cannot be answered with a Reversal.
- **Learned Combos stay**, on the same meter. A known Combo and your Signature Technique both cost 100, so at 100 you
  choose: your own super, or the Combo you learned. One meter keeps the screen simple; the choice is the fun part.
- **Slower Momentum, and a little for getting hit:** 6 per Hit you land, 10 per Block, and 5 each time you are Hit
  (today: 25 per Hit landed, 25 per Block, nothing for being Hit). Today the player who is winning earns half as much
  Momentum again as the player who is losing (297 against 205 a match), so a super would mostly help the winner. With
  5 for being Hit, both sides earn about the same (120 against 112). In seeded matches at this rate nearly every player
  reaches 50 around round 3, and about 6 in 10 reach 100 once, around round 5 of 6 (numbers in 1.3 and 1.6). If you
  would rather not add a rule, 10 per Hit and 15 per Block gets the same overall pace without the catch-up.

**What ChatGPT would write:** 45 short super cards (one per fighter plus the four examiners), each a real technique
name, one line of rules from a fixed template, a flavor line and a pose for the artist. Plus one shared card for Full
Guard. The request format is in 1.7.

**The other candidates** are the judgement calls I made for you while wiring the cards (for example, "a Combo you use on
your opponent's turn uses up your Combo until your next turn"). Most are small; I flag the five I would look at first.

---

## 1. Momentum: a Cover Up guard at 50, a Signature Technique at 100

### 1.1 The current rule

- **Meter:** each player has one Momentum meter, cap 100 (`content/editions/second-printing/learned-combos.json`).
- **Gain:** +25 to the attacker for each Hit (the defender lost HP), +25 to the defender for each Block (no HP lost,
  whatever absorbed it). Never from Focus. A Combo's own Attack, and a Defense a Combo committed, earn none (decisions
  237 and 245). No card grants Momentum.
- **Spend:** a known Learned Combo, by paying its printed Momentum. Every one of the 59 Learned Combos prints 100. Once
  per controller cycle; a Combo used on the opponent's turn spends that cycle (decision 243).
- **Learning:** a free draft of 1 of 3 Combos at each Belt promotion, at most 2 known, plus at most one quiet
  Breakthrough offer a match (decisions 226, 237 and the calm Combo offers).

### 1.2 Why it exists

The Combo redesign (`docs/combo-redesign-options.md`, recommendation A + B) moved Combos off Focus so they never compete
with the Market, and paid for them with a meter filled by playing well. 25/25 was chosen by measuring Combo uses per
game (80 Master games: about 1.5 uses per player a game, `docs/second-printing-waves.md`). It was tuned for Combos you
must first learn, not for a super everyone has from turn 1.

### 1.3 What the meter does today (measured)

Seeded Second Printing Quick Duels on the current engine (`SecondPrintingGame`, the runtime pack's 602 running cards,
Locations on, Combo learning on), seeds 1001-1150, fighters paired by seed as in `tests/engine/combo-learning.test.mjs`,
both seats played by the same computer level. "Earned" counts every Momentum a player would have gained in the match
(Hits plus Blocks, including amounts the 100 cap threw away), so "reaches 100" means "earned 100 at some point",
whether or not it was spent. The script is a read-only harness around the engine (it changes no repository file).

| Computer level (games) | Rounds | Hits landed / Blocks per player | Momentum earned per player | Reaches 50 | Reaches 100 | Reaches 150 | Reaches 200 | First 50 (round) | First 100 (round) | Combos used per match |
|---|---|---|---|---|---|---|---|---|---|---|
| Student (150) | 5.9 | 7.6 / 2.5 | 250 | 100% | 99% | 90% | 72% | 1.4 | 2.3 | 2.3 |
| Certified (150) | 5.9 | 7.5 / 2.7 | 255 | 99% | 98% | 90% | 72% | 1.4 | 2.3 | 2.4 |
| Master (60) | 5.9 | 7.6 / 2.8 | 258 | 100% | 98% | 87% | 69% | 1.3 | 2.3 | 2.1 |

Also measured (Certified, 100 games): an average Hit costs the defender **2.5 HP**; the **winner** of a match earns 297
Momentum and the **loser** 205 (Master: 315 and 201). Hits outnumber Blocks about three to one, because any HP lost
counts as a Hit even when a Defense was played.

What this means: at today's rate the meter is full by round 2 or 3 in almost every match, and a player earns enough for
two or three 100-point spends. A super that every fighter has from turn 1 would fire two or three times a match, and
mostly for the player who is already winning.

### 1.4 The two-step meter

**One meter, cap 100, two marks.** The meter shows a notch at 50. Spending is always the player's choice; nothing fires
on its own.

**Full Guard, the Cover Up guard (50 Momentum), every fighter.**
- *Timing:* a Reaction to a strike targeting your fighter, after the Attack is declared and before you commit a
  Defense (the window Reaction Items already use).
- *Effect:* this strike gets **+3 Guard in any zone**. It adds to a Defense card if you play one; with no Defense card,
  your fighter defends with DEF + 3 in every zone. Once per round.
- *Limits:* it grants no Reversal and earns no Momentum (as decision 245 rules for a Defense a Combo commits), and it is
  not a Defense card, so "when your Defense Blocks" triggers do not fire unless a Defense card was also played.
- *Why +3:* the best printed Guard in the Second Printing is 4 (2 cards), most Defenses are Guard 2 (37 of 57), and the
  starter Cover Up prints Guard 1 in any zone. +3 in any zone is "fairly substantial" (the owner's words) without
  making a strike pointless: a Power 2 Attack from an ATK 3 fighter into DEF 3 goes from 2 damage to none, but a big
  Attack with bonuses still gets through.
- *Name:* "Cover Up" is already the starter Defense's name. Options: keep it (the guard is the "real" Cover Up the card
  teaches), or name the meter move **Full Guard** and leave the card alone. Claude's lean: **Full Guard**, so a
  player never confuses the card with the meter.

**Signature Technique (100 Momentum), one per fighter.**
- *What it is:* a fighter's own super, printed on a small card beside the fighter (like the Boss Profile sits beside a
  Boss). It is not in the deck, the hand or the Market, and it cannot be drafted, discarded or stolen.
- *Timing:* your own Yell, as an Attack that is not a card play (like a Learned Combo's Attack). Once per controller
  cycle, shared with Learned Combos.
- *Shape:* each super uses one of three templates, so they are all priced the same and the engine needs one generic
  resolver per template, not one per fighter:

| Template | Rule | Built from (engine pieces that exist) |
|---|---|---|
| **Strike** | Power 5 Attack in its printed zone (or Any). It cannot be Reversed. On Hit, one small rider in the fighter's style (from the closed list in `docs/card-writing-guidelines.md`: draw 1, 1 Barrier, 1 status, +1 Speed, 1 Focus). | `playPhysicalAttack`, riders, statuses |
| **Throw** | Power 3 Attack that ignores Guard from Defense cards (DEF and Armor still count). On Hit, the defender is Crumpled 1. | `ignoreGuard`-style strike procedure, `applyStatus` |
| **Flurry** | Two strikes of Power 3 in two different legal zones you choose. Each strike is defended separately. | the bounded repeated strike (decision 245) |

  Every template is priced to the same target: **about 6 HP from an average fighter (roughly a quarter of 25 HP)**
  against a typical defence, which is two to three average Hits today (an average Hit costs 2.5 HP, 1.3). The pricing is checked with seeded games before
  ChatGPT writes riders (1.6).
- *Limits:* the Attack a super makes earns no Momentum (as a Combo's Attack does not), counts as an Attack for "your
  next Attack" text, and counts as "Trigger one learned Combo" for the Red Belt exam only if the owner wants it to
  (Claude's lean: no; the exam is about Combos).
- *Real techniques only:* the name is a real technique from a real art (boxing, Muay Thai, karate, judo, taekwondo,
  capoeira, wrestling, kung fu, aikido, jiu-jitsu, lucha libre); the flavor is Paper-Fu.

### 1.5 How supers relate to Learned Combos

Learned Combos also cost 100 Momentum today, so the two must be designed together.

| Option | How it works | For | Against |
|---|---|---|---|
| **A. Fold Combos into supers** | Retire Learned Combos as earned cards; each fighter's super is their only 100-Momentum move. The 59 Combo cards become Market Katas or are archived. | Simplest rules; one thing to learn; supers feel special. | Throws away 59 written and programmed cards, the Belt draft and Breakthroughs; promotions lose their reward. |
| **B. Two meters** | Momentum pays for Cover Up and the super; Combos get their own meter (for example "Technique" filled by Belt tasks). | No competition between the two. | Two meters on a phone strip; more to explain; the Combo meter needs its own tuning. |
| **C. One meter, the super is a permanent Combo slot** (Claude's lean) | The super is "a Learned Combo you always know". It does not count toward the 2 known. At 100 you choose: super or a known Combo. Cover Up at 50. Once per controller cycle covers both. | One meter, one menu; Combos keep their draft and Breakthroughs; the choice is a real decision; the mat already has the "Use Combo" action and the decision sheet. | A player with two good Combos rarely uses their super (fine: the super is the floor, Combos are the reward). |
| **D. Supers at 100, Combos re-priced to 75** | As C, but Combos are cheaper than the super. | Combos used more often. | Every Combo's price changes (printed MOMENTUM on 59 cards); Combos at 75 are close to the guard. |

Claude's lean: **C**, with the slower gain below, because it keeps everything already built and adds the least to the
screen.

### 1.6 Retuning the gain

The meter's amounts are data (`momentum.perHit`, `momentum.perBlock` in `learned-combos.json`), so retuning is a data
change plus a table revision so older saves keep 25/25.

Targets for a typical match (Certified against Certified, about 6 rounds):
- reach 50 (Cover Up) in most matches, around the middle of the match;
- reach 100 (a super or a Combo) about once a match, in the second half, and not every match;
- a player who is losing (blocking more) gets there a little sooner than one who is winning.

Measured the same way (Certified against Certified unless named; 150 games for the first rows, 100 for the rows with
a "Hit taken" amount, 60 for Master). The "Hit taken" amount is not in the engine today: those rows add it to the
tally only, so their Combo uses are slightly low.

| Per Hit landed / per Block / per Hit taken | Earned | Reaches 50 | Reaches 100 | First 50 (round) | First 100 (round) | Winner / loser reaching 100 | Combos used per match |
|---|---|---|---|---|---|---|---|
| 25 / 25 / 0 (today) | 255 | 99% | 98% | 1.4 | 2.3 | 100% / 94% | 2.4 |
| 15 / 15 / 0 | 158 | 99% | 84% | 2.3 | 3.8 | n/m | 1.5 |
| 10 / 15 / 0 | 121 | 97% | 62% | 2.7 | 4.6 | 77% / 49% | 1.0 |
| 10 / 15 / 0 (Master) | 124 | 95% | 62% | 2.7 | 4.6 | 82% / 42% | 0.9 |
| 10 / 10 / 0 | 110 | 97% | 56% | 2.9 | 5.2 | n/m | 0.9 |
| 8 / 12 / 0 | 99 | 91% | 40% | 3.3 | 5.5 | n/m | 0.6 |
| 8 / 12 / 3 | 123 | 100% | 66% | 2.8 | 5.1 | 77% / 55% | n/m |
| **6 / 10 / 5** (Claude's lean) | 116 | 100% | 62% | 3.0 | 5.4 | 67% / 56% | n/m |
| 8 / 12 / 6 | 147 | 100% | 89% | 2.4 | 4.4 | 92% / 85% | n/m |
| 6 / 10 / 8 | 141 | 100% | 88% | 2.4 | 4.6 | 87% / 89% | n/m |

("n/m": not measured in that run. The winner and loser columns of the 0-per-Hit-taken rows come from a separate
100-game run of the same seeds.) Student games run a few points lower at the slower rates (10/15: 55% reach 100,
first 100 in round 4.7).

**Claude's lean: 6 per Hit landed, 10 per Block, 5 per Hit taken.** It meets all three targets: everyone reaches 50
(round 3 of about 6), about 6 in 10 players reach 100 once and late (round 5), and the loser keeps pace with the winner
(56% against 67% reaching 100, where today's rule gives the winner a clear edge and 10/15 gives it 77% against 49%).
These numbers count Momentum earned, before any spending: a player who spends 50 on Full Guard reaches 100 later or
not at all, which is the intended trade. Re-measure once supers exist, because a super ends matches sooner.

**Simpler alternative: 10 per Hit landed, 15 per Block**, no new rule. Same overall pace (62% reach 100, round 4.6),
but the winner reaches 100 far more often than the loser.

Other options the owner may prefer:
- **Momentum per HP lost** instead of per Hit taken ("rage"): a stronger comeback against big Attacks; harder to read
  on the meter.
- **Keep the meter after spending only the excess** (spend 100 from 130 leaves 30): already how the meter works, up to
  the cap; a higher cap (150) would let players bank a guard after a super.
- **Lose Momentum when you Pass a Yell without attacking**: punishes stalling; adds a rule.

### 1.7 What ChatGPT would write

One request file in `docs/for-chatgpt/` (row 6 on the running list), sent after the owner picks the option in 1.5 and
the rate in 1.6:

- **45 Signature Technique cards:** the 41 fighters and the four Fundamentals examiners (The Dummy, Alice, Bob, the
  Formless). For each: `name` (the real technique, with its art in brackets where useful, for example "Kakato Geri
  (Axe Kick)"), `template` (Strike, Throw or Flurry), `zone`, `rider` (Strike only, from the closed list), `rulesText`
  (one sentence in the template's wording), `flavorText` (one line, Paper-Fu humor), `realTechniqueNote` (one line on
  what the real technique is, for the card dossier), and an art brief (the fighter's pose for the technique).
- **One Full Guard (Cover Up) card:** rules text, reminder text and flavor, shared by every fighter.
- **Glossary entries:** Momentum, Full Guard, Signature Technique.
- **Constraints:** `docs/card-writing-guidelines.md`; no two fighters share a technique; the technique fits the
  fighter's printed style (their ability and tags); no invented techniques.

Starting suggestions for ChatGPT (one real technique per fighter, chosen to fit each fighter's ability; ChatGPT may
replace any):

| Fighter | Suggested technique | Template |
|---|---|---|
| Auntie Parry | Kote Gaeshi (aikido wrist reversal) | Throw |
| Baron von Backflip | Aú Batido (capoeira cartwheel kick) | Strike |
| Blurred Monk | Fa Jin palm (tai chi) | Strike |
| Boo-Fu | Drunken Fist (Zui Quan) | Flurry |
| Coach Karen | Seoi Nage (judo shoulder throw) | Throw |
| Coupon Carl | Teep (Muay Thai push kick) | Strike |
| Crash Test Dummy | Double-Leg Takedown (wrestling) | Throw |
| Custodian Kwon | Ashi Barai (foot sweep) | Throw |
| Disco Dojo Dan | Spinning Back Fist | Strike |
| Doodle Bopper | Superman Punch | Strike |
| El Pollo Rojo | Hurricanrana (lucha libre) | Throw |
| Flaming Monk Dude Broski | Tie Shan Kao, Iron Mountain Lean (bajiquan) | Strike |
| Glitterpunch | Bolo Punch | Strike |
| Gramma Uppercut | Gazelle Punch | Strike |
| Honorable Trash Panda | Snake Creeps Down (tai chi) | Throw |
| Ink Fist | Wing Chun Chain Punch | Flurry |
| Janitor Joe | O Goshi (judo hip throw) | Throw |
| Karatesaurus | Kakato Geri (axe kick) | Strike |
| Knuckleton the Brawler | Liver Shot (boxing) | Strike |
| Late Bell Lee | One-Inch Punch | Strike |
| Librarian Lin | Tomoe Nage (circle throw) | Throw |
| Margo Two-Forms | Morote Teisho (double palm heel) | Flurry |
| Master Bento Blitz | Flying Knee (Muay Thai) | Strike |
| Master Mimen | Shuto Uchi (knife-hand strike) | Strike |
| Miss Direction | Switch Kick (feint and switch) | Strike |
| Mr. Clip | Clinch Knee (Muay Thai plum) | Strike |
| Paper Crane | Mae Tobi Geri (jumping front kick) | Strike |
| Punchline Pete | Overhand Right | Strike |
| Ronin Reroll | Nukitsuke (iaido draw cut, empty hand) | Strike |
| Sensei Ducktape | Juji Gatame (cross armbar) | Throw |
| Sentry Bobby | Counter Cross (boxing) | Strike |
| Sir Kixalot | 540 Kick (taekwondo) | Flurry |
| Some guy named Steve | Haymaker | Strike |
| The Belt Collector | Harai Goshi (sweeping hip throw) | Throw |
| The Nerfhammer | Tettsui Uchi (hammer fist) | Strike |
| The Rebooter | Ushiro Mawashi Geri (spinning hook kick) | Strike |
| Three Squirrels in One Gi | Hook, Uppercut, Hook (boxing triple) | Flurry |
| Tia Three Gates | Sanchin Zuki (three-battles thrust) | Flurry |
| Venue Val | German Suplex (wrestling) | Throw |
| Wavey Davey | Bob-and-Weave Hook | Strike |
| Whirlwind Wynn | Tornado Kick (taekwondo 360 roundhouse) | Strike |
| The Dummy (examiner) | Mae Geri (front kick) | Strike |
| Alice (examiner) | Gyaku Zuki (reverse punch) | Strike |
| Bob (examiner) | Ippon Seoi Nage (one-arm shoulder throw) | Throw |
| The Formless (examiner) | Stop Hit (Jeet Kune Do) | Strike |

### 1.8 Engine and screen work (after the owner decides)

- **Data:** `momentum` gains `perHitTaken`; `learned-combos.json` gains `guard` (`{ cost: 50, guard: 3, perRound: 1 }`) and `signature` (`{ cost: 100 }`);
  signature cards are a new design type keyed to a fighter by data (the fighter's catalog ID on the signature card),
  never a code branch on a fighter.
- **Engine:** three generic template resolvers; Full Guard as a Reaction action in the existing incoming-strike window;
  the super as an always-known Combo in `comboActions`. New table revision; older saves keep 25/25 and no supers.
- **Bots:** Certified and Master spend 50 on Full Guard when the strike would deal 3 or more, and 100 on whichever of
  super or Combo the look-ahead scores higher.
- **Mat:** the existing Momentum meter gets a notch at 50; "Full Guard · 50" joins the Reaction choices; "Super · 100"
  sits beside "Use Combo". Both themes, phone first, 44 px targets, reduced motion skips the super's flourish.
- **Tests:** seeded matches repeat exactly; the measured rates in 1.6 hold within a band; the First Printing is untouched.

---

## 2. Learned Combos: how they are learned

| # | Current rule | Why | Options |
|---|---|---|---|
| 2.1 | A free draft of 1 of 3 Combos at each Belt promotion, on one sheet (decisions 226, 237 and the calm Combo offers). | Promotions become a "new technique" moment; no Market tension. | Keep; or 1 of 2 (faster); or only at Green and Black Belt (rarer, more special, fits supers better). |
| 2.2 | At most 2 Combos known; when full, forget one on the same sheet. | Keeps the strip readable on a phone. | Keep; 1 known plus the super (option C above makes 2 + super = 3 things at 100). Claude's lean with supers: **1 known**. |
| 2.3 | Breakthrough: performing a Combo's pattern may offer it, at most once a match, chance 6%, a quiet chip for 2 turns. Patterns are the First Printing patterns. | A surprise that teaches the patterns; was too frequent (about 2 a player a game) before the cap. | Keep; remove (drafts only); or make it the only way to learn (no drafts). The patterns themselves are First Printing patterns and could be rewritten for Printing 2.5. |
| 2.4 | Each Combo exists once at a table: two players never know the same Combo. | "One instance per card" as the Combo policy prints. | Keep; or allow duplicates (simpler supply, less interaction). |
| 2.5 | Once per controller cycle; a Combo used on the opponent's turn (Reversal, after a Block) spends that cycle (decision 243). | Stops two Combos in one exchange. | Keep; or once per round; or once per turn of each player. |

## 3. Timing and order rulings (decisions 226, 237, 243, 245)

| # | Current rule | Why | Options |
|---|---|---|---|
| 3.1 | "Each player" effects resolve in seat order starting from the active player (226). | One fixed order, easy to replay. | Keep; or initiative order. |
| 3.2 | On Reveal choices (Locations) are answered before initiative is decided (226). | The scene must be set before speed is compared. | Keep; or after initiative (the fastest player answers first). |
| 3.3 | "After a combat fully resolves" waits for any Reversal to resolve (237, 243). | A Reversal is part of the same exchange. | Keep; or before the Reversal (triggers can then change whether a Reversal is worth it). |
| 3.4 | One-Two-Oh-No: the defender's Reversal window opens after the whole Attack; its On Hit happens on each strike that hits; "after this Attack resolves" happens once, after strike 2 (245). | Strike 2 is not a new card play. | Keep; or a Reversal window after each strike (stronger defence against multi-strikes). |
| 3.5 | A Reversal never draws from Flow (243: Not Today, Gravity). | Flow is the attacker's tempo reward. | Keep; or let it (Reversals become stronger). |
| 3.6 | A Location's own Flow does not count as "Flow at play" (237). | "At play" means the card brought it. | Keep; or count it (Locations matter more). |
| 3.7 | Cards citing a "recorded original target" (I Meant To Do That, Per My Last Elbow) replay at the fighter the recorded Attack targeted when declared; no replay if that fighter is gone (245). | Printed text; multi-fighter tables. | Keep; or the current opponent. Both cards are also in the one-card-at-a-time copy pass. |

## 4. Blocks, Guard and Equipment (decisions 210, 216, 226, 243, 245)

| # | Current rule | Why | Options |
|---|---|---|---|
| 4.1 | "Wholly Blocked" means the Attack caused zero actual HP loss, whatever absorbed it (Barrier, DEF, Armor) (226). | One test the engine and the player can check. | Keep; or only a Defense card's Block (makes Barrier and Armor weaker for Combo patterns). |
| 4.2 | A Dodge that Blocks counts as a Block for Appeal Denied and Catch and Release Program (245). | Printed text says Block. | Keep; or Dodges never count (Dodge becomes its own thing). |
| 4.3 | A Defense committed by a Combo fills no Momentum (245). | A Combo's own action never pays the meter. | Keep (also applies to Full Guard in section 1). |
| 4.4 | A printed Any zone is not a printed Low (226). | "Printed Low" checks the card. | Keep; or Any counts as every zone for "printed" checks. |
| 4.5 | "Guard granted by Ongoing effects" means effects printed Ongoing (243). | Literal reading. | Keep; or any lasting Guard. |
| 4.6 | With two Accessories, "exhaust their Accessory" takes a ready one, the first equipped (243); Office Cubicle Maze keeps the first-equipped of equal-DEF Armor (245). | Deterministic without a prompt. | Keep; or let the controller choose (one more prompt). |
| 4.7 | Equipment with a printed Hands slot uses Hands under the Weapons' two-Hand limit (210). | Matches the printed slot. | Keep. |
| 4.8 | Reimburse restores HP at most once per round however many Reimburse cards you hold (210). | Printed keyword limit. | Keep; or once per card. |
| 4.9 | Durability is an optional house rule, off by default; Weapons and Armor print a normal and a Wear price; strict caps Common 7, Rare 8; Gear never wears (216). | Owner decision; prices from 10,000 seeded matches. | Open items from the roadmap: the name ("Durability" or "Wear and Tear") and the price cap. |

## 5. Turns, Focus and the Market (decisions 231, 243)

| # | Current rule | Why | Options |
|---|---|---|---|
| 5.1 | A "first paid purchase" opportunity is used by the first paid purchase even when the discount cannot lower it (243). | Literal reading. | Keep; or the first purchase the discount actually lowers. |
| 5.2 | Parking-Meter Punt's surcharge lasts "this round" as printed (243). | Printed text. | Keep. |
| 5.3 | Three-Piece, No Biscuit always uses the higher Power (243). | Avoids a pointless choice. | Keep. |
| 5.4 | The balanced opening Market widens its price limit until at least 12 cards qualify (231). | The opening Market repeated the same cheap cards. | Keep; or a smaller guarantee (one cheap Attack only). |

## 6. Bosses (decision 241)

| # | Current rule | Why | Options |
|---|---|---|---|
| 6.1 | The end of each Boss Turn counts as the Boss's Hide; Paper Cut triggers on each Boss Attack declared; Denied does nothing to a Boss; Stapled costs the Boss's next Attack 1 Power unless it matches the recorded zone. | The Boss has no hand, Focus or Hide. | Keep; or give the Boss a small "hand" of telegraphed Attacks so Stapled and Denied work as printed. Revisit with the boss redesign. |
| 6.2 | A phased Boss is Enraged only by its Stage card's Enrage rule unless a phase says so in data. | Lets a redesigned boss choose. | Keep. |
| 6.3 | Every Second Printing Boss Profile that runs can be drawn (no Boss unlocks in the Second Printing yet). | No Boss collection exists in the Second Printing. | Keep; or carry First Printing Boss unlocks over by catalog ID at the cut-over (`docs/second-printing-cutover-plan.md`). |
| 6.4 | The Boss never gains Momentum, Combos or XP. | Boss power comes from its Stage. | Keep; with supers, consider a telegraphed Boss super at Enrage (data only). |

## 7. Assists, progression and the starter deck (decisions 224, 230, 240; the Dec 5 starters)

| # | Current rule | Why | Options |
|---|---|---|---|
| 7.1 | Care Package: five Common Market cards for one bout, off by default; never in shared tables; never a clean win; pay unchanged (230). On the First Printing every card counts as Common. | A handicap for struggling players. | Keep; the First Printing note goes at retirement. |
| 7.2 | The Fundamentals is recommended, not required; exams tuned to about 75-80% for a solid player (224). | The Formless was a bottleneck. | The parked retune (shorter exams, one lesson each). |
| 7.3 | Field Commendations (240), awaiting the owner: one small permanent upgrade per fighter after their three Story chapters. | Fighter progression. | Pick the shape; note that a Signature Technique upgrade (for example its rider) is a natural Commendation. |
| 7.4 | The starter deck is 15 cards: 5 Bad Habits and one each of the 10 starter Techniques. The rewritten starters exist but are not yet dealt (`docs/second-printing-cutover-plan.md`, M1). | Fixed deck everyone shares. | Deal them as built (Claude's lean); or the September experiment (3 Bad Habits plus two new starters, `scenarios/starter-deck-experiment.json`); or 4 Bad Habits. |
| 7.5 | Bad Habit: 0 Focus; once in your Yell you may discard it for 1 Focus. | Junk that thins and pays a little. | Keep; or "destroy it for 1 Focus" (deck thinning, as Custodian Kwon's ability does). |

## 8. Errata cards (ready to send)

Blitzed Expectations, Policy Reference Library and Mail-Canal Sorting Dock cannot be dealt as printed. Fixes are in
`docs/for-chatgpt/printing-2.5-card-fixes.md` (row 1 on the ChatGPT list, ready). If the owner chooses option C in 1.5,
Policy Reference Library's recommended fix ("see 1 extra choice when you next draft a Combo") still works; its
alternative ("Pay 1 Focus: gain 25 Momentum") would need re-pricing at the slower rate (25 Momentum is then two and a
half Hits).

---

## The five to look at first

1. **Momentum and supers (section 1):** option C and the 6/10/5 rate (or 10/15 without the catch-up), or your
   preference.
2. **How many Combos a player knows (2.2)** once supers exist.
3. **Breakthroughs (2.3):** keep, or drafts only.
4. **Starter deck (7.4):** the rewritten starters as built, or fewer Bad Habits.
5. **Statuses on a Boss (6.1):** revisit with the boss redesign.
