# Decisions: mobile/u1-home-play (PR #74)

Folded into docs/owner-decisions.md by the lead at the end of the Dec 17 push.

| ID | Decision | Why |
| --- | --- | --- |
| Mobile-1 | Peer actions share one primitive, `.action-pair` (app/ui/globals.css) | U1. A primary and its alternative sit on one row when every label fits on one line and take a full row each when they don't; no lone half-width straggler, no nowrap, no smaller type. Flex `1 1 0` with `min-width: fit-content` measures the real labels, so there is no hard-coded breakpoint to drift when copy changes, and a label can still wrap inside a full-width button at 200% zoom. Used by Home's Orientation Day band, the first-match offer (and every tour offer), and the shared first-visit HeroCard (the Ladder's today). |
| Mobile-2 | Stacked under their copy, Orientation Day and HeroCard actions stop at 30rem | A pair spanning a 620px tablet band reads as two slabs; 30rem keeps both in thumb reach without changing phones (≤ 430px). |
| Mobile-3 | Ladder roster filters: four equal cells, 2×2 below 336px | Four short labels fit one row from 336px with 6px inline padding; below that a balanced 2×2, never 3 + 1. 336 is measured: "On loan"/"Untried" need 66px cells. |
| Mobile-4 | Friend tabs read "Pass & play", "By link", "Open invite"; columns size to their labels | Short enough to share one row at 320px without a two-line tab (ChatGPT U1 suggestion). The paste field keeps its full "Open an invite or a postcard" label. |
