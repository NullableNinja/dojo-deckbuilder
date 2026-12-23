# Card tiles at 12 px, and the bar steps aside for the keyboard (SN-159)

Screens lane, Dec 23 2026. Two of the lead's decisions in one feature PR.

## Card tiles keep the 12 px floor

Mobile-2's 12 px sweep found the small Standard faces on the Card Library, the binder and Home's card of the day
printing names at 10.5-11.5 px, the Focus and Cost words at 10 px, the one-line effect at 11 px (its trigger word at
10 px) and the badge and spine words at 10 px. These faces are the item, so the floor applies.

- `CardFace` takes `tile`, set by the three callers that show a card as the item itself: the Library grid
  (`printing-page.tsx`), the binder and shelves (`collection-shelf.tsx`) and the card of the day
  (`daily-challenge-ui.tsx`). The Standard face marks itself `data-tile`, and its tile rules do the rest.
- On a tile every word is 12 px or more. A long name wraps instead of shrinking: three lines in a pip's taller head,
  two on a shelf, as before. The one-line effect stays clamped to two lines; the card's detail has it whole.
- Focus and Cost become an icon beside their number: Focus is a bullseye (the aim), Cost a coin (a solid disc), drawn
  as CSS masks in the pill's own colour, so both themes follow. The words stay for a screen reader, and the face's
  label already says both in full. From the read version up (210 px) the words come back.
- The word tab under the badge widens a little and tightens its letter spacing, because "POWER" at 12 px is wider than
  the tab a 10 px word needed.
- Every tile still fits at 360, 390 and 412, so the grid's minimum tile width stays.
- **Not a tile:** the hand fan's pip on the mat keeps the floors the strip a fan leaves needs. The mat's callers never
  pass `tile`. The Two Faces face is a different face a player may wear and is not part of this sweep.

## The Thumb Tabs bar steps aside for the on-screen keyboard

While a text field has focus and the visual viewport is more than 150 px shorter than the window, the bar slides down
out of sight and out of the tab order (`app/shell/keyboard-open.ts`, `data-keyboard` on the bar). It comes back on
blur or when the keyboard closes.

- Only transform and visibility change, so the bar's space stays reserved and nothing reflows when it goes or returns.
- With reduced motion it simply goes and returns; with motion on it slides (160 ms).
- 150 px is more than a browser's own bars move. A pinch zoom shrinks the visual viewport too, so a scale other than 1
  never counts. A desktop never shrinks its visual viewport for a field, so it is unchanged.
- Pinned rows above the bar (a screen's action row, a dock) keep their place: they sit on the reserved space, so they
  do not jump when the bar returns.
- Screens-2's `savedScreenScroll()` (#565) is not on main yet and this needs no scroll memory, so nothing is
  duplicated.

## Questions for the owner

None.
