# Gold Stars: each fighter's Personnel Track

> **Rebuilt Dec 18, 2026 (owner).** The size caps below (+3.5 points a perk, +12.5 for the track: GS-3, GS-10) are
> revoked, and the levels have changed. The track as it plays now, its measured sizes and its rules are in
> docs/decisions/gold-stars/personnel-track-v2.md and `content/fighter-upgrades.json` (`sizeLimit`, `measured.levels`).
> The rest of this study is kept as the record of why the first track was small.

The owner (Dec 17): *"Redesign Gold Stars as a permanent stat bonus per level (e.g. L1 +5 HP, L2 +1 ATK, L3 +1 DEF,
L4 +1 SPD, more after). Design the full ladder of levels and balance it."* It is per fighter ("see what YOU come up
with"), and folds in the owner's earlier five-step idea:

1. +5 HP
2. Conditioning (choose Attack, Defense or Speed)
3. Promotion with a new special attack
4. A new skin
5. Something cool

This document describes what Gold Stars do today, shows why the literal ladder can't ship, and lays out the ten-level
**Personnel Track** that replaces the Field Commendation. Its numbers come from seeded paired simulations, and it ends
with the art the track needs. The track is built on branch `push/gold-stars-track` (its own PR); this document also
rides with the Auto pacing study's doc PR so it can be reviewed first.

## 1. Gold Stars today (before this change)

- **What they are.** A rare career material (`content/fighter-upgrades.json` `material`, id `gold-star`). There is no
  wallet counter. The Workshop record (`paper-fu-forge-workshop-v1`, `app/forge/workshop.ts`) is a ledger:
  - Gold Stars earned are derived from the career, from Clearance Level rewards and completed series, plus recorded
    grants;
  - each spend is recorded;
  - a spend whose upgrade was retired is refunded on read.
- **Where they come from.**
  - Clearance Levels 7, 12, 17, 22 and 27 grant one each, and Level 30 grants two.
  - The halfway marks of Levels 9, 14, 19 and 24 grant one each: 11 in total by Level 30.
  - Each completed booster series grants one (`secondPrinting.mirrorCompletionRewards`).
  - Story Mode v2 lists Gold Stars as chapter and arc rewards, but nothing credits them to the Workshop yet:
    `grantStamps` had no caller outside tests. This change credits them, earmarked per fighter (section 4).
- **What they bought.**
  - **A Field Commendation** cost 1 Gold Star, one per fighter, with the option changeable for free. The choices
    were Conditioning (+1 max HP), Fast-tracked (Green Belt ability from turn 1, for fighters with a Belt-gated
    ability) and Second Wind (heal 1 once at half HP, for the others).
  - **A card refinement** cost 1 Gold Star: +1 Attack Power or +1 Guard on an owned Second Printing Market card, at
    most one per match.
- **How the engine plays them.** The table option `seatUpgrades` (`engine/seat-upgrades.mjs`) is checked against the
  rules file. It only plays in the player's own matches against the computer (the Forge Five activity list,
  `app/forge/workshop-table.ts`), never on the computer's seat, a shared table, an event or a resumed match.
- **Size limit (revoked Dec 18).** No upgrade could move a fighter's paired-seed win rate by more than **3.5 points**
  (then `sizeLimit.winRatePoints`).
- **UI.** The Forge's Upgrade a fighter screen; a Field Commendation line on the Personnel File; the Loadout's HP
  ledger; a line on the mat's fighter panel; a fight-log line when Second Wind heals.

There was no per-fighter level, XP, skin or special-attack system. The Personnel File's per-fighter progress was
the three Mastery seals:

- Bronze: 3 matches;
- Silver: 5 wins;
- Gold: 12 wins, one of them inside 6 rounds.

## 2. Why the literal ladder can't ship

Paper-Fu's numbers are small. A hit deals ATK + the card's Attack Power, minus DEF + the card's Guard, so one point of
ATK is a third or more of a typical hit.

Each upgrade below was measured with `node scripts/probes/fighter-track-probe.mjs 600` on the Second Printing:
Certified bots in both seats, the upgraded seat alternating by seed, each seed played with and without the upgrade
(paired).

| The owner's example | Win-rate change | ±95% |
|---|---|---|
| +1 max HP | +1.7 | 1.0 |
| +3 max HP | +6.0 | 2.0 |
| **L1: +5 max HP** | **+12.0** | 2.7 |
| **L2: +1 printed ATK** | **+34.7** | 4.1 |
| **L3: +1 printed DEF** | **+33.2** | 4.1 |
| **L4: +1 printed Speed** | **+20.8** | 4.3 |

Stacked, those four levels would take a fighter who wins half their matches to winning nearly all of them:

- the Fundamentals' bots and the Ladder's pass band (52-64%) stop meaning anything;
- the Quarterly Review and Story balance break;
- because upgrades only ever play against the computer, a maxed fighter never meets a fair fight again.

The Speed number is the Tempo rule at work (Option C: whoever goes first holds Tempo, +1 on one Attack or Defense, +2
at a lead of 2 or more), so a printed Speed point both wins initiative and feeds Tempo every round.

So the track keeps the owner's shape (HP first; then Attack, Defense or Speed; a promotion with a signature move; a
new look; more after), but each step that plays is a **small, measured perk** rather than a printed stat point.

## 3. The Personnel Track

Ten levels per fighter, filed in order on the fighter's Personnel File (or the Forge's Upgrade a fighter screen). Each
level costs Gold Stars, and some also ask for a Mastery seal the fighter has earned, so a fighter's track grows with
the matches you play as them. Levels that **play** count only where Gold Star upgrades always have (your own
matches against the computer). Levels that are a **look** change only how the fighter appears.

| Level | Name | Price | Needs | What it does | Kind | Measured (points ±95%, 1,500 seeds) |
|---|---|---|---|---|---|---|
| 1 | Conditioning | 1 ★ | — | +1 max HP | plays | +2.5 ±0.8 |
| 2 | Specialty (choose; change it free) | 1 ★ | — | **Opening Strike** (Attack): on their first turn, their first Attack +1 Attack Power · **Opening Guard** (Defense): first Defense each match +1 Guard · **Quick Start** (Speed): +1 Speed in round 1 | plays | +3.3 ±1.4 · +3.1 ±1.4 · +2.3 ±2.1 |
| 3 | Promotion | 1 ★ | Bronze Seal | A **Signature Move**: the first time they earn a Belt promotion in a match, their next Attack gets +1 Attack Power | plays | +2.9 ±1.1 |
| 4 | Field Uniform | 1 ★ | Bronze Seal | A new uniform on the Personnel File and the mat | look | — |
| 5 | Legend File | 2 ★ | Silver Seal | A gold-leaf Personnel File, the title Legend, and their own victory pose on the K.O. poster | look | — |
| 6 | Conditioning II | 1 ★ | Silver Seal | +1 more max HP (two in all) | plays | +2.5 ±0.8 |
| 7 | Brass Nameplate | 1 ★ | Silver Seal | Their name in brass on their Character card at the table | look | — |
| 8 | Signature Finisher | 2 ★ | Silver Seal | When the Signature Move lands, the bout reel and the K.O. poster show their own finishing pose | look | — |
| 9 | Dress Uniform | 1 ★ | Gold Seal | A gold-trimmed dress uniform | look | — |
| 10 | Black Folder | 2 ★ | Gold Seal | The top of the track: a brass plate on the Personnel File and the title Black Folder | look | — |

**Whole track (all ten levels), by Specialty:** Attack **+12.3** ±2.0, Defense **+11.8** ±2.0, Speed **+10.3** ±2.4. (Second Wind measured +2.3 when
it was level 8; it is not on the track now.)

**Ranks** (GS-13, docs/design/fighter-ranks-study.md Option B): the ten levels are five ranks of two, Temp (1-2),
Associate (3-4), Specialist (5-6), Manager (7-8) and Partner (9-10), with New Hire before level 1. A fighter holds a
rank once both its levels are filed, and each rank asks for at most one seal, so level 8 asks for the Silver Seal
(it asked for Gold before). Ranks are data (`fighterTrack.ranks` and each level's `rank`); no power or price changed.

**A full track costs 13 Gold Stars.** The owner's five-step core (levels 1 to 5) costs 6.

How the owner's two shapes map onto it:

- **"+5 HP"** became +1 at level 1 and +1 at level 6. +2 HP alone measured +5.5 points, over the 3.5-point
  per-level limit.
- **"+1 ATK, +1 DEF, +1 SPD"** became the level 2 Specialty: Attack, Defense or Speed, each a once-a-match edge at
  about +2 to +3 points. You pick the stat the fighter leans on, and can change it for free between matches. That is
  the five-step idea's "Conditioning (choose)".
- **"Promotion with a new special attack"** is level 3: the Signature Move fires off the fighter's first Belt
  promotion. The mechanic is generic (no card or fighter ID anywhere in the engine). Each fighter's move needs a name
  and a pose: see "For ChatGPT" below.
- **"A new skin"** is level 4, the Field Uniform. A second, dress uniform is at level 9.
- **"Something cool"** is level 5, the Legend File: a gold-leaf file, a worn title and a personal victory pose on
  the K.O. poster.
- **"More after":** levels 6 to 10 are one more HP and four looks (Brass Nameplate, Signature Finisher, Dress Uniform,
  Black Folder), so the late track is a chase without power creep. Four levels play and six are looks.

### Old versus new

| | Before (Field Commendation) | Now (Personnel Track) |
|---|---|---|
| Per fighter | one slot, filed once for 1 Gold Star | ten levels, filed in order, 13 Gold Stars in all |
| What plays | one option: Conditioning +1 max HP (+2.7), Fast-tracked (+0.8) or Second Wind (+2.4) | Conditioning +1 HP (+2.5), a Specialty (Opening Strike +3.3, Opening Guard +3.1 or Quick Start +2.3), the Signature Move (+2.9), Conditioning II +1 HP (+2.5) |
| Most a fighter gains | +2.7 win-rate points | +10.3 to +12.3 (cap 12.5) |
| Changing your mind | the option, free | the Specialty, free; a level only in the visit it was filed |
| Gates | a Gold Star | price, the level before, and the fighter's Mastery seals at levels 3, 5 and 8 |
| Looks | none | six: Field Uniform, Legend File, Brass Nameplate, Signature Finisher, Dress Uniform, Black Folder |
| Where | the Forge's Upgrade a fighter screen; a line on the Personnel File | the full track on the Personnel File's Record tab and on the Forge's screen |
| Card refinements | +1 Attack Power or Guard, one a match | unchanged |

### How the numbers were chosen

The first draft measured too big, and it was cut back three times. All figures are paired seeds on the Second
Printing:

1. **+2 HP at level 1** measured +5.5, so it went down to +1 (+2.5).
2. **Specialty II (the Specialty working twice, at level 7)** measured about +6, and took the whole track to +16, so
   it became the Brass Nameplate.
3. **The Signature Move at +2**, and an Opening Strike that waited across turns for the first Attack, measured +6.1
   and +3.9. They went down to +1 and to "the first turn's first Attack". **Second Wind** (+2.3) moved off the track,
   and level 8 became the Signature Finisher look.

The perks add up almost exactly (the four singles sum to +11.2; the stack measured +10.3 to +12.3), so the ceiling is
about the sum of the four levels that play.

### Caps

- **Per perk (revoked Dec 18):** at most +3.5 win-rate points (then `sizeLimit.winRatePoints`). Every perk is measured, and
  `tests/career/fighter-upgrades.test.mjs` fails if the recorded measurement is over.
- **Whole track (revoked Dec 18):** at most **+12.5 points** (then `sizeLimit.trackWinRatePoints`). In the probe, the average
  fighter wins 47.8% without the track and about 60% with all of it (58.1% to 60.1%, by Specialty): the top of the
  40-60% balance band (`docs/BALANCE.md`). Fighters already above the band
  (Venue Val 71%, for example) were above it before; the track is a vs-computer bonus and never touches mirror
  balance, because the computer's seat and shared tables never carry it.
- **One Specialty** per fighter: Opening Strike, Opening Guard and Quick Start don't stack.
- **Refinements** are unchanged: one refined card a match, sharing the Forge Five's slots.
- Nothing about a printed card or a fighter's printed stats changes. Mirror matches, friend and online duels,
  the Daily Bout, Case Files, Kata, the Fundamentals and the Quarterly Review all play printed.

### Speed and Tempo

Quick Start is the only perk that touches Speed. It adds 1 to the fighter's current Speed in round 1 only
(`engine/seat-upgrades.mjs` `perksOpeningSpeed`, read in `currentSpeed`). That can win the first round's initiative,
so the fighter holds Tempo for that round (+1 on one Attack or Defense, or +2 at a lead of 2 Speed or more). From
round 2 on, the printed Speed and Belt Speed decide, as before. A permanent +1 Speed measured +20.8 points; Quick Start
measured +2.3 ±2.1.

## 4. Gold Star supply and pacing

A career earns 11 Gold Stars from the level track by Level 30, plus one per completed booster series. A full track
costs 13, and levels 1 to 3 (the three that play first) cost 3. So by Level 30, a typical player can take one or two
favourite fighters to the top, or bring four or five fighters through Promotion. The track is a long per-fighter chase,
not a power spike. The Mastery seals pace it too: a fighter needs 3 matches for level 3, 5 wins for level 5, and 12
wins (one inside 6 rounds) for level 9.

**Story Mode's Gold Stars are earmarked for the fighter whose case paid them** (decided by the lead, Dec 18). Story's
case and arc rewards are `for` the case's fighter. When a Story result pays them, `app/forge/story-stars.ts` files each
grant in the Workshop once, earmarked for that fighter, and only that fighter's track can spend it: you master the
fighters you actually play. A fighter's track draws on their own Story Gold Stars first, then on the general ones (level
track, series). With Story's Act I paying 8 Gold Stars a case plus 6 for the arc (PR #111), a fighter whose Story you
finish can file levels 1 to 7 of their track from it, and the general Gold Stars go to the rest. Before this change
Story's Gold Stars were shown but never credited.

## 5. Where it shows

- **Personnel Files.** The Record tab replaces the old Field Commendation line with the full Personnel Track:
  - the Gold Stars to spend, and how many more this fighter has from their own Story case;
  - a ten-notch brass meter;
  - the Specialty radio group, once filed;
  - a "File level N: name · price" button, which says why when it can't;
  - "Return level N's Gold Stars" while the visit lasts;
  - one row per level, each one filed (brass), next (ink outline) or ahead (muted), tagged "Plays in your matches"
    or "Look", with its price and any seal it needs. A filed look reads "Art on order" until its art exists.

  It uses paper, ink and brass tokens only (never green), and is checked in both themes.
- **The Forge's Upgrade a fighter screen** shows the same panel, with a fighter picker and chips for every fighter
  with a filed level.
- **The Play setup's My upgrades row** names the level a fighter carries ("Personnel Track: Level 3 · Promotion").
- **The Loadout dialog's Max HP ledger** splits the HP by level ("Fighter 25 · Personnel Track Conditioning +1 ·
  Conditioning II +1"), and Active effects lists each perk.
- **The mat's fighter panel** names the perks under "Personnel Track".
- **The fight log** says when a perk fires: "Personnel Track: your next Attack gets +1 Attack Power."

## 6. Saves and data

- **Saves can break (owner).** A Field Commendation spend is refunded on read (`spendStands`), so those Gold Stars
  come back and the player can file level 1 or 2 with them. Nothing migrates.
- **Data.** `content/fighter-upgrades.json` gets `fighterTrack.levels[]`: `level`, `id`, `label`, `price`, `line`,
  and optionally `needs` (a seal), `effect`, `choices[]` (each with `stat` and `effect`), `upgrades` (a later level
  that doubles an earlier choice; no level uses it now) and `cosmetic`. `fighterCommendation` is retired.
- **Engine.** `engine/seat-upgrades.mjs` reads `seatUpgrades[].track[{ character, effects }]` instead of
  `commendations`. Every perk must be an effect a level prints, compared by canonical JSON. Perk abilities resolve
  through a small vocabulary:
  - triggers: `startOfTurn`, `startOfAnyTurn`, `promotion`;
  - conditions: `always`, `hpAtOrBelowHalfMax`, `nextAttackUnboosted`, `nextDefenseUnguarded`;
  - actions:
    - `heal`;
    - `thisTurnAttackPower`, an Attack bonus for this turn;
    - `nextAttackPower` and `nextDefenseGuard`, which add the same "next Attack" and "next Defense" statuses the
      printed cards use, so they wait for that Attack or Defense.

  There is also one effect kind, `openingSpeed`. Nothing branches on a card or fighter.
- **Digests.** The golden "no upgrades deals exactly as before" digests do not move. A table without `seatUpgrades`
  is untouched.

## For ChatGPT (art/canon)

Each fighter (41 today) needs these to fill the track's looks. Until the art exists, the levels file and show an
"Art on order" tag.

1. **Field Uniform** (level 4): one alternate-uniform version of each fighter's standing sprite, idle and the
   poses the mat uses. The same pose set and size as the current sprites, transparent background.
2. **Dress Uniform** (level 9): a gold-trimmed formal version of the same set.
3. **Signature Move** (level 3), per fighter:
   - a name (canon, in the fighter's voice);
   - one attack pose for the reel and the mat, transparent background, sized like the existing attack poses.
4. **Signature Finisher** (level 8): one finishing pose per fighter for the bout reel and the K.O. poster, when
   their Signature Move lands. It may reuse the Signature Move pose with a finishing variation.
5. **Legend File** (level 5):
   - one gold-leaf Personnel File frame (one asset, shared by every fighter);
   - one personal victory pose per fighter for the K.O. poster.
6. **Black Folder** (level 10): one brass plate graphic for the Personnel File (shared).

The Brass Nameplate (level 7) needs no art; it is drawn with the brass tokens.

## Decided (lead, Dec 18)

1. **Gold Star supply.** Story Mode's per-fighter grants feed that fighter's track (section 4); the level-up grants stay
   as they are, with no Gold Star at every level-up. Revisit after the design study if players' main fighters still
   cannot reach the top.
2. **The power ceiling** stayed at +12.5 points for the whole track (measured +10.3 to +12.3); revoked Dec 18 (GS-18).
