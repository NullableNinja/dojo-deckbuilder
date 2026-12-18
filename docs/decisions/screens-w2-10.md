# Decisions: screens/w2-10-nav-owner (design study W2-10)

Folded into docs/owner-decisions.md by the lead at the end of the Dec 17 push.

| ID | Decision | Why |
| --- | --- | --- |
| SN-48 | The Kata shelf (#kata) lights the same tab as The Fundamentals: Learn for a new player (the stand-in is "inside" every page under Learn, however deep), Play for a veteran. tests/shell/hidden-modes.test.mjs's kata→Play pin is updated to it. | Lead call: since #110 Kata is a child of The Fundamentals. |
| SN-49 | The learning routes are one section: Learn, The Fundamentals, the Kata shelf and Quick Start (moved from the Desk) all sit inside Learn for a new player and inside Play for a veteran. Rules and the Field Manual stay reference pages in the Desk. Folding Quick Start into Learn, and moving the Today hub under Play, wait for the owner. | The learning routes lit different tabs than their breadcrumbs; Quick Start was the odd one out. |
| SN-50 | One route-to-section map, `routeSection(tabs, route)` in app/shell/site-navigation.ts: the bar's lit tab and the top bar's breadcrumb both come from it, so the crumb always names the lit tab (as the bar is drawn for this player); a page that lights no tab names its owner. shell:check now fails on a crumb that differs from the lit tab. | The crumb read the owner ("Play") while the bar lit the Learn stand-in. |
| SN-51 | One name for the exams: The Fundamentals, shortened to "Fundamentals" on the narrow top bar through a place's `short` name (never "Exams"); a one-word title over 10 characters steps down to 16px at 420px and under, so it fits at 360. | Two names for one page. |
