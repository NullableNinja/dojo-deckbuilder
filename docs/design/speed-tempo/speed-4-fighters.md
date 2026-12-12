# Second Printing Speed-4 fighters: follow-up for the per-card pass

Owner decision (Speed & Tempo, answer 2): the Second Printing's eleven Speed-4 fighters are re-priced **one card at a
time in the planned per-card pass**, not by a printing-wide rule. No fighter stats were changed with the Tempo rule.

## Where the printings stand after Option C

Rule as built: whoever goes first this round holds Tempo, +1 or +2 when 2 or more Speed ahead at Honor; a Speed tie
alternates the first seat (`content/dojo-game.json` `turn.tempo`, `content/editions/second-printing/tempo.json`,
`engine/tempo.mjs`). Measured with the study's harness (`sim/measure-after.mjs`, Certified bot in both seats, Quick
Duel, same fighters and seeds as `sim/options/screen.mjs`):

| | SPD4 v SPD3 (n=308, about ±5.6) | SPD2 v SPD3 (n=112, about ±9) | +1 SPD paired (200 seeds) |
|---|---|---|---|
| First Printing, before | 46.8 | 59.8 | +20.0 |
| First Printing, after | **51.9** | 56.3 | +19.0 ±8.5 |
| Second Printing, before | 24.4 | 76.8 | +16.4 |
| Second Printing, after | **30.2** | 72.3 | +21.0 ±7.6 |

The First Printing is inside the 50–55 target. The Second Printing's fast fighters still pay a full ATK or DEF point
for a Speed point worth much less: the gap to 50% is about 20 points.

## The eleven fighters (Second Printing, each vs all 28 Speed-3 fighters, both seats; n=56 each, about ±12)

Every one has HP 25 and ATK + DEF + SPD = 9. Win rates from `sim/fast-fighters.mjs second` (`sim/fast-fighters-second.json`).

| Fighter | ATK | DEF | SPD | Win % vs SPD 3 | Gap to 50 |
|---|---|---|---|---|---|
| DDB-CHR-CORE-027 Paper Crane | 2 | 3 | 4 | 21.4 | −28.6 |
| DDB-CHR-CORE-002 Baron von Backflip | 2 | 3 | 4 | 23.2 | −26.8 |
| DDB-CHR-CORE-011 El Pollo Rojo | 2 | 3 | 4 | 23.2 | −26.8 |
| DDB-CHR-CORE-032 Sir Kixalot | 3 | 2 | 4 | 23.2 | −26.8 |
| DDB-CHR-CORE-009 Disco Dojo Dan | 3 | 2 | 4 | 25.0 | −25.0 |
| DDB-CHR-CORE-037 Three Squirrels in One Gi | 3 | 2 | 4 | 26.8 | −23.2 |
| DDB-CHR-CORE-023 Master Bento Blitz | 3 | 2 | 4 | 28.6 | −21.4 |
| DDB-CHR-CORE-038 Tia Three Gates | 2 | 3 | 4 | 30.4 | −19.6 |
| DDB-CHR-CORE-041 Whirlwind Wynn | 3 | 2 | 4 | 30.4 | −19.6 |
| DDB-CHR-CORE-013 Glitterpunch | 3 | 2 | 4 | 35.7 | −14.3 |
| DDB-CHR-CORE-006 Coupon Carl, Black Belt in Fine Print | 2 | 3 | 4 | 37.5 | −12.5 |

Notes for the pass:
- Ordering inside the table is within noise at n=56; the tier as a whole (30.2%, n=308) is the reliable number.
- The study measured a Second Printing ATK or DEF point at about +33 to +37 points of win rate, so one point back on
  each fighter would likely overshoot; the pass should measure each card after its change.
- Skylight Pitch Terrace (DDB-LOC-CORE-042) says Tempo "gives +2 Attack Power instead of +1". The stacking rule is
  now "adds on top" (+1 becomes +2, +2 becomes +3); its copy should say so when that card comes up in the pass.
- Disco Dojo Dan's Green ability reads "if you have Tempo after gaining Speed this way". Under the new rule a mid-round
  Speed gain no longer grants Tempo, so the ability only fires when Dan already goes first.
