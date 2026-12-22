# Decision: the match result on a phone held sideways (December 2026)

**Bug.** At 915x412 (a big phone held sideways) the match result's top could not be reached: the result's scroller
(`.mr`) stood at scrollTop 0 while the mode line, the headline ("You lost." / "Auto won it.") and the start of the
Incident Report sat 74 to 146px above it, and "Back to setup" / "New bout" sat below the fold, not pinned. At 844x390
it was fine. A 1024x600 window lost its mode line the same way.

**Cause.** `app/result/match-result.css` gave every window from 900px wide the desktop sheet, `.mr { display: grid;
place-items: center }`. A sheet taller than its window is centred into negative space, above the scroll origin, where
no scrolling reaches. 915x412 is over 900px wide, so a phone sideways got the desktop sheet; 844x390 is not, so it kept
the phone layout with its pinned dock.

**Fix.** A phone held sideways uses the phone layout, keyed on the repository's own landscape-phone query
(`(max-width: 1099px) and (max-height: 500px) and (orientation: landscape)`, as in globals.css and ladder.css): the
short-phone rules and the Incident Report chip take it too, and the desktop sheet is
`(min-width: 1100px), (min-width: 900px) and (min-height: 501px)`. Where the sheet still meets a short window, it
centres only while it fits (`place-items: safe center`) and otherwise starts at the top and scrolls to its dock. Nothing
else moves: tablets upright (820x1180) and sideways (1180x820) and the desktop (1440x900) fit their sheet and keep
their look. One window that fit only by spilling into the sheet's own 28px margin (1280x720) now starts at that margin
and scrolls 7px.

**Evidence.** `scripts/probes/measure-result.mjs` now measures 915x412, 1024x600 and 1180x820 too, and fails a sheet
that starts above the scroll origin, a phone whose dock is not pinned, and a dock button out of view. On main it fails
at 915x412 (sheet at -172px, dock not pinned, primary at 552px) and 1024x600 (sheet at -69px); with the fix it passes
in both themes. `tests/result/result-short-landscape.test.mjs` pins the three media queries and the safe alignment.
Before/after shots of the result at the six standard sizes plus 915x412 and 1180x820, both themes and both saves, and of
home, cards, play and the Ladder, are on the shots branch under `mat-feel/result-short-landscape/`.
