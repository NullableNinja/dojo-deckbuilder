# One-line heads on a phone held sideways (SN-158)

Screens lane, Dec 23 2026. Follows PfScreen in landscape (#542, SN-155/156), which left five routes falling back to
the page flow at 844x390 because their page heads took two lines above the screen.

## What changed

- **Collection (every tab).** On a phone on its side the folder tabs and the collector score with Merit share one
  line: the folder shell lays its tab row and panel out in the page's grid (`display: contents`), the head takes the
  row's end. The Clearance Level is read, not drawn, because the shell's agent chip already shows it ("CL 30"). Merit
  takes its short label, as on a small phone, and the pager's "2 of 6" steps aside (its arrows stay). Every tab keeps
  the same head, so turning tabs never moves it. The Packs screen now fits at 844x390, 915x412 and 667x375 (its body
  136, 150 and 121px; the minimum sideways is 96).
- **Ladder pick.** The record strip and the three ways to play share the row above the pick, and the page keeps no
  foot room under the screen (the phone block's 50px outranked the screen's own reset). "Choose your field agent" is
  read, not drawn: the action row says it ("Pick a fighter to clock in"). Clock in loses its frame's padding; its
  button stays 44px or more. The pick fits at all three sizes (body 135, 157 and 110px).
- **The page around any sideways screen** keeps 6px between its rows, and a folder's tab row 6px above its panel.
- **The fit measure** (`pf-screen.tsx`) walked up the screen's parent boxes to find the room below it. A
  `display: contents` box has no box of its own, so it is skipped and the room is measured from the last box that has
  one. With no such box in the chain (every route before this change) the result is the same.

`scripts/check/phone-screens.mjs` holds `#collection` and `#ladder` to a fixed screen on their side (`fitsSideways`).

## Left in the page flow on purpose

- **Today's Daily Bout.** Its date row and tabs (105px), the matchup head (79px) and the Fight row with its stake line
  (82px) leave its body at about -64px at 844x390. Folding everything foldable onto one line (head beside tabs, the
  eyebrow read not drawn, the stake beside Fight, no panel foot room) still leaves about 56px, under the 96px minimum,
  and 667x375 is 15px shorter again. It keeps the flow fallback, Fight pinned and visible.
- **Collection Series.** With the one-line head its body is 87px at 844x390 (110px at 915x412, where it now fits);
  at 667x375 its picker, count and four filters wrap to two lines. Closing 9px would mean shaving several margins of a
  few pixels each, which a font or a long series name would undo. It keeps the flow fallback below 915x412.
- **Boss Blitz cases** are not a screen on their side (SN-156): they keep their two columns.

## Questions for the owner

None.
