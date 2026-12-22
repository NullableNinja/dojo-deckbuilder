# First five minutes (lane L15)

How quickly a brand-new player reaches a won, hand-played bout, and the presentation calls made to shorten it. The
background is the x-factor study's "Gaps the research flags": Orientation and the Dummy bout should get there in a couple
of minutes, one-thumbed, in both themes. In the main log's columns; the lead folds them into docs/owner-decisions.md.

The path, read from the code: a new save opens on Home, whose lead is Orientation Day (`app/home/home-lead.ts`,
`needsOrientation`). "Fight the Dummy" starts the first-match spotlight tour (`content/tours/first-match-second-printing.json`)
on the seeded match against the Crash Test Dummy, after a face-off. That match is the Dummy bout and the first win.

| # | Decision | Detail and reason | Who | Status |
|---|---|---|---|---|
| F5-D1 | On Orientation Day's mat the tour speaks through a coach strip, not the guide's paper note | The note was 135 to 278px tall at 390x844 and covered the hand on 9 of 13 steps and the dock's buttons on 4. The strip is one row of portrait, "Step n of m", More, Pause and Skip tour (all 44px), then the action in one bold line and the lesson in quieter ink, cut to three lines. It stands on the dock's buttons (`placeCoach`, `app/learn/tour/spotlight-geometry.ts`), so it covers only the dock's own prompt line, and moves to the top edge when it would cover a lit control. The Forge's how-to keeps the note. | Claude (L15), lead-approved scope (Dec 22) | Done |
| F5-D2 | Explain steps fold into the next do step: the player does the thing instead of pressing Next | `TourRunner` with `fold` (the mat only). An explain step followed by a do step is that step's lead-in: the do step's control is lit at once, the lesson shows as the strip's second line, and doing the thing passes both. Nothing is removed from the tour file and no step id changed. A lead-in whose do step is not on offer still shows alone, with Next, so it is never skipped unread. Folded lead-ins take no slot: "Step n of 10" instead of 13. | Claude (L15), lead-approved scope | Done |
| F5-D3 | Where each folded lesson now lives | `welcome` (HP and the goal, in the guide's own words): the lesson line of `initiate`, Step 1, with both HP bars still ringed. `damage` (Card + ATK − DEF = damage): the lesson line of `wild-swing`, Step 4, with the clash result still ringed, until the player picks Wild Swing up. `belt` (XP and Belts): the lesson line of `finish-turn`, Step 8, with the Belt tab still ringed. Each is also in More, in the lit control's description and in the step's live announcement. | Claude (L15) | Done |
| F5-D4 | Four do steps get a brief: `initiate`, `to-ascend`, `buy`, `finish-turn`, in both printings' files | The strip's action line is a step's brief. These four had none, so the strip would have shown their whole text in bold. Each brief keeps the step's concept: "Your turn starts in Initiate: press Start attacking.", "Fighting done: press Done · Upgrade to go shopping.", "Buy Margin Cutter: it joins your discard pile." (Certified Palm Stamp on the First Printing), "Press End turn: Hide draws you a fresh seven." Their full text is unchanged. `tests/learn/first-match-tour.test.mjs` requires a brief of at most 60 characters on every do step. | Claude (L15) | Done |
| F5-D5 | The tour's measuring and its two note styles move out of `spotlight-overlay.tsx` | `spotlight-measure.ts` finds the lit controls and places the note or the strip; `tour-notes.tsx` draws the guide's note and the coach strip. The overlay's step component went from 165 lines to 80. Behaviour is unchanged for the Forge. | Claude (L15) | Done |
| F5-D6 | Mat CSS stays inside its ratchet | The strip's rules share the note's paper, border and shadow; four selector lists in `spotlight.css` became `:is()` lists with the same specificity. The mat's CSS is 84,161 bytes gzip against its recorded 84,178. | Claude (L15) | Done |

## Not decided here (for the lead)

- **The hit moment's length with motion on.** The first throw holds the mat about 7 s before the next step at full motion
  (1.8 s reduced), and Wild Swing's turn about 12 s (4.6 s). That is the impact animation's length; shortening it is a
  mat-wide motion decision, not an Orientation one.
- **The face-off before the match.** One tap ("FIGHT!") and about 1.5 s before the first step. Skipping it for Orientation
  Day changes the match's opening ceremony.
- **The Upgrade desk on Orientation Day.** Buying (Step 7) opens a full-screen Market sheet; teaching Ascend with a
  smaller desk is a tour-content and mat decision.
- **"Speed 3 vs 1" under the scrim in dark.** The initiative tag reads at low contrast while dimmed by the scrim in dark;
  it is not a lit control, so it was left as is.
