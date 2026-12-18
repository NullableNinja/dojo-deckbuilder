# Decisions: screens/nav-today-play (the owner's two navigation calls, made by the lead on Dec 18)

Folded into docs/owner-decisions.md by the lead at the end of the push.

| ID | Decision | Why |
| --- | --- | --- |
| SN-90 | Today, the Daily Bout, the Job Board and the Quarterly Review are Play's: the PLAY tab is lit ("inside") on all four and the top bar's breadcrumb reads Play (one map, `routeSection`, W2-10). Today is a tile in the Desk's Play drawer (after Quick Duel, Story Mode and the Ladder) and joins it when it opens (Level 4). Today's back arrow goes to Play; its desks' back arrows still go to Today. | The lead's call for the owner: they are fights, and on a phone PLAY is where a player looks for one. |
| SN-91 | The Desk drawer that held Today is the Office: the Department Bulletin and the Away sparring row. The Desk itself keeps the Bulletin and the reference pages (Rules, the Field Manual, Search). | "DESK keeps the Bulletin and the office pages"; a drawer named Today with no Today in it would mislead. |
| SN-92 | Quick Start folds into Learn: it is the training path's first step ("Read first", a reading with its own Read Quick Start link, not counted in the meter and never the ember "next", so a new player's first action stays Fight the Dummy). It has no Desk entry and no second link under Practice and reference. #quickstart and #quickstart/<topic> still open it, search still finds it, and its back arrow goes to Learn. Home's "Learn in 10 minutes" and the Orientation skip note now point at Learn. | The lead's call for the owner. |
| SN-93 | Every old address still lands: #today, #today/daily, #today/jobs, #today/review, #daily, #jobs, #review, #today/schedule(/…), #quickstart(/…) and #home/weekly-incident (tests/shell/site-navigation.test.mjs). shell:check now expects Play lit on #today, #daily, #jobs and #review, and the Desk on #bulletin. | No old link dead-ends. |
