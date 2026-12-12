## From bug-hunt-3 (Dec 12)
- (a) After a hand back, handBackSession rebuilds the Ringside session without the mat save's control/watched; taking over again files earlier hand-played turns as Auto. -> fixed by the one auto-play runtime (wave 2/3), add a test there.
- (b) eliteReward excludes rare perks that were only offered (not taken); from level 3 elites often offer Desk Items only.
- (c) Reloading mid-match with Auto on finishes the bout at once (75% Merit split) instead of resuming — matches the documented unattended rule; owner may want resume instead.
- (d) Dojo Record export code leaves out the timesheet and PTO.
- (e) Ladder grudge matches are advertised as "walk on", but nothing skips them; only route choice avoids them (bug-hunt-8, rules question).

## From lane 17 (Ladder page split, Dec 12)
- (e) follow-up, owner question: should a grudge match be skippable? Today nothing skips one: only the route choice at the fork avoids it, and the page never offers the Grudge sheet's "Skip it" button. Default taken: the copy follows the rule. The one line that still says "walk on" is the `before-rival` stop words in app/ladder/ladder-orders.ts (lane 03's file while it moves the run rules to engine/ladder/), so lane 17 leaves it to lane 03 / the merge desk: "It is off the clock: watch it, fight it yourself, or walk on." -> "It is off the clock: watch it or fight it yourself. Only the route you pick at the fork avoids one." If the owner wants grudge matches skippable instead, it is a rules change (a pass on a rival stop in the run rules) plus the Grudge sheet's existing `onSkip`.
