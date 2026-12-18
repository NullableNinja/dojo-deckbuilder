I couldn't write findings.md: the harness blocks subagents from writing report files, so the full findings are below. The scripts and raw results are in /tmp/claude-0/-home-user-dojo-deckbuilder-2b/c16cb258-74b6-594b-aa7b-7a76e58cecbb/scratchpad/speed-tempo-study/sim/. Nothing in the repository was changed.

**Verdict: Speed matters a lot. Keep the stat. What it needs is a clear definition, visibility on the mat and a re-price of fast fighters, not more weight.**

## What Speed does today
- **Turn order.** At the start of each round (Honor), fighters go from highest to lowest current Speed. A tie goes to the referee marker, and a player beats a Boss on a tie. The order is locked for the round.
- **It unlocks Tempo Advantage.** If you are strictly faster, once a round you get +1 Attack Power on an Attack or +1 Guard on a Defense card. The engine spends it automatically, so it lands on an Attack about 95% of the time.
- **Speed changes during a match:**
  - The Green Belt promotion gives +1 SPD permanently.
  - Equipment and Technique effects raise or lower it.
  - Second Printing only: Rush Order gives +2, Wet Floor and Laminate give −2, and some Locations add Speed.
- **Card text that checks Speed.** 69 First Printing cards mention it. In the Second Printing it is only 9 cards (7 fighters, 2 Locations) plus those three statuses.
- **What it does not do.** It does not draw cards, open extra Defense windows or give Focus, apart from one First Printing starter effect that gains Focus "if fastest".
- **The fighter budget.** Every fighter has ATK + DEF + SPD = 9. There are 2 fighters at SPD 2, 28 at SPD 3 and 11 at SPD 4, the same in both printings. A Speed point costs a fast fighter one point of ATK or DEF. The Fundamentals Dummy has SPD 1.
- **What players see.** SPD is on the fighter card, the stat strip and the loadout ledger ("Higher Speed acts first and can spend Tempo"). The strike breakdown shows "Tempo +1" when it is spent.
  - Nothing tells the player why someone has initiative ("The opponent has initiative").
  - The "Tempo ready" chip (app/mat/mat-view.ts) shows on both fighters every round, including the slower one, who cannot use it.

## What "Tempo" means today
1. **Tempo Advantage (the rule).** The once-a-round +1 for the faster fighter. It refreshes at Honor, a tie gets nothing, tagging doesn't refresh it, and Bosses never use it. A few Second Printing cards build on it: a Location makes it +2, a Learned Combo spends it for +2 Guard, and a Boss Attack gets +2 if you already spent it.
2. **The "Tempo" table setting.** An on/off switch for the rule and nothing else. Speed still orders turns when it is off. The Daily Bulletin turns it off in "Slow Motion Week" and "Power Outage".
3. **The "Tempo" Auto battle style.** A bot personality that favours cards that add Speed or Focus and cheap cards, and spends all its Focus. It changes no rules. It wins less than Balanced against the Certified bot: 37% vs 52% in the First Printing and 43% vs 63% in the Second.

## Value of one stat point (500 seeds per printing; win-rate points, ±95%)
Each seed was played with and without the change, with the changed seat alternating, Certified bot in both seats.

| Change on one fighter | First Printing | Second Printing |
|---|---|---|
| +1 HP | +2.6 ±1.4 | +3.0 ±1.5 |
| +1 ATK | +29.4 ±4.2 | +37.0 ±4.4 |
| +1 DEF | +27.2 ±4.2 | +32.6 ±4.3 |
| +1 SPD (everything Speed does) | +20.0 ±5.1 | +16.4 ±4.4 |
| +2 SPD | +26.4 | +24.0 |
| +1 SPD, turn order only | +13.0 | +9.0 |
| +1 SPD, Tempo only | +7.6 | +8.4 |
| +1 SPD with the Tempo setting off | +12.0 | +5.2 ±4.3 |

- One SPD point is worth about 7 HP in the First Printing and 5.5 HP in the Second.
- It is worth about 0.7 of an ATK or DEF point in the First Printing and about 0.5 in the Second.
- Its value is roughly turn order plus Tempo. Card text that reads Speed adds nothing you can measure.
- +1 SPD changed the winner in 38% (First) and 28% (Second) of matches, but about a quarter of those changes turned a win into a loss. +1 ATK almost never does that.

## Speed sweep (same fighter on both sides, opponent at SPD 3, 400 seeds per cell)
Win rate of the tested side. The SPD 3 row is the control and reads about 54 rather than 50 from seed noise (±2.5), so compare against it.

| Tested SPD | First, Tempo on | First, Tempo off | Second, Tempo on | Second, Tempo off |
|---|---|---|---|---|
| 1 | 17.3 | 30.5 | 27.0 | 41.5 |
| 2 | 22.5 | 29.8 | 38.0 | 44.8 |
| 3 (control) | 54.8 | 54.5 | 54.3 | 54.3 |
| 4 | 76.3 | 67.0 | 69.0 | 61.8 |
| 5 | 84.8 | 71.8 | 80.0 | 62.5 |
| 6 | 86.0 | 72.3 | 83.0 | 69.3 |

Speed works like a "faster than you" switch, not a scale. The big jump is from tied to +1. A +2 lead adds a bit because it survives a −1 effect or the other fighter reaching Green Belt first. Beyond that it flattens.

## The fast fighters are mis-priced
- Every SPD-4 fighter against every SPD-3 fighter, as printed: 41.6% wins in the First Printing and 25.2% in the Second. With Tempo off it drops to 30.2% and 16.9%.
- The same pairs with the fast fighters set down to SPD 3: 18.0% and 13.8%. So their Speed point is real, but it doesn't make up for the ATK or DEF point they paid for it.
- The two SPD-2 fighters win 59.8% and 76.8% (only 112 games each, so treat this as a rough guide).
- In random roster duels where printed Speeds differed, the faster fighter won only 41% (First) and 23% (Second).
- The Daily Bulletin's "Slow Motion Week" makes this worse for fast fighters.

## How Tempo plays out
- Every match had at least one Tempo spend, even equal-Speed pairings, because of Green Belt and Speed effects.
- About 5.3 spends per match in the First Printing and 5.9 in the Second.
- About 0.9 spends per match turned a strike from blocked to hit, or the reverse (approximate).
- Average match length goes from 6.38 to 6.62 rounds (First) and 5.60 to 5.93 (Second) when Tempo is off.
- 59% of random pairings have equal printed Speed.

## Options to discuss with Tommy (none built)
1. **One definition everywhere:** "Speed decides who goes first each round; if you're faster, once a round you get +1 on an Attack or a Defense (Tempo)."
2. **Presentation-only mat fixes:** show "Tempo ready" only on a fighter that is actually faster right now, and give initiative a reason ("Goes first: SPD 4 vs 3").
3. **One word, one meaning:** keep "Tempo" for the rule and its table switch, and rename the Auto style. It is really a "spend every Focus, buy cheap" style.
4. **Re-price fast fighters:** for example, let SPD-4 fighters keep a 10-point budget, or make Tempo worth more to the faster side. Fighter stats are canonical data, so this needs its own measured proposal before anything changes.
5. **Progression plan:** a flat +1 SPD reward (worth about +16 to +20) would be far too strong, which agrees with the plan's choice of Specialties. The "First Step" Specialty (+1 SPD in round one only) still needs to be checked against the plan's +2.9 limit.

Removing Speed altogether would mean reworking turn order, the Green Belt reward, Tempo, three Second Printing statuses, Locations and 69 First Printing cards. The version not worth keeping is Speed without Tempo, which is worth only +5 ±4 in the Second Printing.

## Caveats
- The bots spend Tempo automatically, so a person who saves it for a bigger strike might get slightly more from it.
- Each win rate is good to about ±2.5 points at 400–500 seeds.
- The roster duels use only 41 distinct fighter pairings. The SPD-4 vs SPD-3 matchups above are the cleaner measure.
- For the "turn order only" and "Tempo only" rows, I added the +1 in just that one place using study-only copies of the game code.