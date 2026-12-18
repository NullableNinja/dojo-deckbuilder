# Fighter ranks: a study

**Question (the lead, Dec 18).** Should the merged ten-level Personnel Track (`docs/design/gold-stars-fighter-track.md`)
be presented as five promotion ranks of two levels each, office-ladder titles with a rank-up moment per rank?

**Constraints:**
- no new power: the whole-track cap stays at +12.5 win-rate points, and perks and costs are unchanged unless pacing
  argues otherwise;
- one reward door;
- no branching on an ID.

**Lens:** mobile first (a phone-legible rank ladder on the Personnel File and the Forge's Upgrade a fighter screen),
marketability (is a rank title something to show off?) and retention (time to each rank against the level pace).

This is a study only. Nothing is built until the lead picks an option.

## The short version

- **Recommend Option B: "Ranks, one seal each".**
  - The track's ten levels become five ranks: **Temp → Associate → Specialist → Manager → Partner**. A fighter with
    no filed level is a **New Hire**.
  - Each rank is two levels, and each rank asks for at most one Mastery seal.
  - That needs one change to the data: level 8 (Signature Finisher, a look) asks for the Silver Seal instead of the
    Gold. Power, perks and prices don't change.
  - Each rank's second level files with a rank-up moment, and the title then shows wherever the fighter does: the
    Personnel File, the Forge chips, the mat's nameplate, the VS and K.O. posters, the agent ID card, and ghost names.
- **Pace.** A fighter you play in Story reaches a new rank about as often as you gain a Clearance Level (every 1 to 3
  hours of play). A fighter fed only by the level track ranks up every 6 to 17 hours. That long chase is what Story's
  earmarked Gold Stars were for (decision GS-9).
- **No new currency, cost or power**, and the reward door is untouched: a rank is a name for two filed levels.

## 1. How it maps today

| Rank | Levels | Price (Gold Stars) | Total | Seal asked (today) | Kind |
|---|---|---|---|---|---|
| New Hire | none | — | 0 | — | — |
| **Temp** | 1 Conditioning · 2 Specialty | 1 + 1 | 2 | none | play · play |
| **Associate** | 3 Promotion · 4 Field Uniform | 1 + 1 | 4 | Bronze, Bronze | play · look |
| **Specialist** | 5 Legend File · 6 Conditioning II | 2 + 1 | 7 | Silver, Silver | look · play |
| **Manager** | 7 Brass Nameplate · 8 Signature Finisher | 1 + 2 | 10 | Silver, **Gold** | look · look |
| **Partner** | 9 Dress Uniform · 10 Black Folder | 1 + 2 | 13 | Gold, Gold | look · look |

Each rank pairs cleanly. Every rank has a look, and the first three have a perk, so every rank-up has something to see.
The one ragged edge is Manager, whose two levels ask for different seals. A player who files Brass Nameplate on Silver
then meets a Gold gate halfway through the rank, and that reads as a broken promise on a rank ladder.

## 2. Time to each rank

**Inputs.**
- **Hours to each level:** the progression simulator's typical 45-minute player, time away on, on the decided Target B
  curve (no level over 1,800 Merit, Level 30 at 41,750). Reproduce with `scripts/measure/progression-measure.mjs`
  `typicalHoursToLevels` on that curve.
- **General Gold Stars** arrive at Clearance Levels 7, 9½, 12, 14½, 17, 19½, 22, 24½, 27 and 30 (two). That is about
  4.0, 7.2, 12.1, 17.6, 23.0, 28.1, 33.6, 38.9, 44.1 and 50.5 hours.
- **Seals:** about 9 minutes a match and a 55% win rate playing that fighter. Bronze (3 matches) takes about 30 minutes,
  Silver (5 wins) about 1.4 hours, and Gold (12 wins, one inside 6 rounds) about 3.3 hours of that fighter's matches.
- **Story** pays 8 Gold Stars for a fighter's case on first clear and 6 for the arc, earmarked for that fighter (PR
  #111, GS-9). Estimate: about 45 minutes for a case and 3 to 4 hours for the arc. These are rough; Story's lane has
  the measured numbers.

**One main, fed only by the level track** (every general Gold Star spent on one fighter):

| Rank | Gold Stars | Reached at (hours of play) | Clearance Level then | Gap since the last rank |
|---|---|---|---|---|
| Temp | 2 | 7.2 h | 9 | — |
| Associate | 4 | 17.6 h | 14 | 10.4 h |
| Specialist | 7 | 33.6 h | 22 | 16.0 h |
| Manager | 10 | 50.5 h | 30 | 16.9 h |
| Partner | 13 | after Level 30 (series Gold Stars) | 30 | open-ended |

**One main you play through their Story case and arc** (14 earmarked Gold Stars, plus general ones as they come):

| Rank | What gates it | Reached at (about) |
|---|---|---|
| Temp | the case's first clear | 1 h |
| Associate | the Bronze Seal (3 matches) | 1.5 h |
| Specialist | the Silver Seal (5 wins) | 2.5 h |
| Manager | the arc's 6 Gold Stars, plus Silver (Option B) or Gold (today) | 4 to 5 h (B) / 5 to 6 h (today) |
| Partner | the Gold Seal, plus 13 Gold Stars (14 earmarked) | 5 to 6 h |

**Against the level pace.** On the Target B curve a Clearance Level takes 0.3 to 2.4 hours (Level 10 to 11 about 1.9
hours, each level from 20 on about 2 hours).

- A Story-fed main ranks up at about the same rhythm as the Clearance Level: a rank-up every 1 to 2 hours across the
  first evening or two of their arc.
- A track-fed main ranks up every 10 to 17 hours, five to eight levels apart, which is a long chase.

Ranks don't change those times; they only make them legible. The pacing levers, if the lead wants faster track-fed
ranks, are the supply (more general Gold Stars) or the prices, and the lead has said to keep the level-up grants as they
are and revisit after the design study. So no change is proposed here.

## 3. Options

### Option A: Ranks as a label

The ten levels stay exactly as they are. Ranks are headings that group them in pairs, and a title is earned when a
rank's second level is filed.

- **Data:** each `fighterTrack.levels[]` entry gets a `rank` field, and `fighterTrack.ranks[]` lists `{ id, title,
  line }`. No other change.
- **Moment:** a small stamp ("Promoted: Associate") on the Personnel File, using the level-up ceremony's still version
  under reduced motion.
- **Pros:** smallest change. **Cons:** Manager keeps its mid-rank Gold gate.

### Option B: Ranks, one seal each (recommended)

Option A, plus level 8 (Signature Finisher, a look) asks for the Silver Seal instead of the Gold. Then each rank asks
for at most one seal: Temp none, Associate Bronze, Specialist Silver, Manager Silver, Partner Gold.

- **Data:** Option A's fields, plus one `needs` value (`gold` → `silver` on level 8).
- **Power:** none moves. Level 8 is a look, so the +12.5 cap and every measured perk stand.
- **Pacing:** a Story-fed main reaches Manager an hour or so sooner. A track-fed main is gated by Gold Stars, not seals,
  so their times don't move.
- **Moment:** as Option A, plus the rank's seal shows on the rung ("Manager: Silver Seal"), so a player knows what a
  rank asks for before they spend.
- **Pros:** the ladder reads as five clean steps, one gate each, which matters most on a phone where the player sees
  ranks, not ten rows. **Cons:** one level loses a harder gate (a cosmetic one).

### Option C: Five levels, priced as ranks

The pairs merge, so each rank is filed in one purchase with both levels' perks and looks.

- **Data:** five levels, each the sum of a pair's prices (2, 2, 3, 3, 3).
- **Cons:**
  - the measured perks would be re-paired, so the per-level probe and the "each level ≤ 3.5" test stop fitting;
  - a level costs 2 or 3 Gold Stars, so the early track (one Gold Star at a time from Level 7) loses its small steps;
  - Specialty and Promotion would land together.

Not recommended: it trades granularity for nothing the presentation options don't already give.

## 4. Where a rank title shows (marketability)

A rank is worth having only if other people see it. Each of these places already shows the fighter's name, so the title
is a prefix ("Partner Auntie Parry") or a small line under the name. Each reads the rank from the Workshop record, never
from an ID:

| Where | How | Seen by |
|---|---|---|
| Personnel File header and track panel | title under the name; the rank ladder | you |
| Forge's Upgrade a fighter chips and picker | "Auntie Parry · Manager" instead of "level 8" | you |
| The mat's fighter panel (with level 7, Brass Nameplate) | the title on the brass plate | you and the opponent |
| The VS poster and the K.O. poster | the title over the name | shareable images |
| The agent ID card (`app/platform/agent-card-model.ts`) | your top-ranked fighter's title as a badge | profile, friends |
| Ladder ghosts / Former Employees (`engine/ladder/ghost-staffing.mjs`) | a ghost of a ranked fighter wears the title | other runs |

The VS and K.O. posters and the ID card are the shareable surfaces, so they carry the marketing value. A Partner
title on a K.O. poster is the show-off the owner asked for ("store-ready polish").

## 5. On a phone

- **A five-rung ladder at the top of the track panel:** a horizontal stepper of five 44px-tall rungs (New Hire
  implied). The current rank is filled brass and the next is ink-outlined. Each rung's label is the title, with the seal
  icon under it. At 360px each rung is about 64px wide, which fits the longest title ("Specialist") at the 12px type
  floor.
- **Below it, only the current rank's two levels are open.** Filed ranks collapse to one line each ("Associate ·
  Promotion, Field Uniform"), and later ranks collapse to their rung. This cuts the panel from ten rows to two to four,
  so the File button sits within thumb reach without scrolling.
- **The rank-up moment** is a stamp over the ladder ("Promoted: Specialist"), announced in the panel's `role="status"`
  line. It never moves focus, and under reduced motion it appears without the slam.
- **The Forge's picker** sorts upgraded fighters by rank, and the chips read "Name · Rank".
- Light and dark use the existing brass and ink tokens; nothing new, and no green.

## 6. What building it takes (for the lead's decision)

**Option B:**
- **Data:** `fighterTrack.ranks[]`, a `rank` on each level, and level 8 `needs: "silver"`. Add a test that every
  rank's levels ask for at most one seal.
- **App:** a `rankOf(workshop, fighterId)` helper in `app/forge/workshop.ts`; the ladder stepper and collapsed rows in
  `app/career/fighter-track-panel.tsx`; the title on the Personnel File header and the Forge chips.
- **Moment:** the stamp in the track panel, reusing the level-up ceremony's motion tokens and reduced-motion still.
- **Show-off surfaces:** the mat nameplate, the VS/K.O. posters, the ID card and ghost names, each a separate small
  change. Suggested as a second PR, since those files belong to other lanes.
- **No engine change.** A rank plays no differently, and no digest moves.

## Questions for the lead

1. **Pick an option.** Recommend B.
2. **Titles.** Temp → Associate → Specialist → Manager → Partner, with New Hire for none. The lead's example set is
   kept, with Temp as the first earned rank, because "Promoted from Temp" is a good joke. Any change?
3. **Show-off surfaces.** Build them in this lane's second PR, or hand them to the lanes that own those files?
