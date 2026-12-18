## From bug-hunt-3 (Dec 12)
- (a) After a hand back, handBackSession rebuilds the Ringside session without the mat save's control/watched; taking over again files earlier hand-played turns as Auto. -> fixed by the one auto-play runtime (wave 2/3), add a test there.
- (b) eliteReward excludes rare perks that were only offered (not taken); from level 3 elites often offer Desk Items only. -> fixed in lane 14: only taken rares are ruled out; a rare never offered this chapter still comes first.
- (c) Reloading mid-match with Auto on finishes the bout at once (75% Merit split) instead of resuming — matches the documented unattended rule; owner may want resume instead. -> lane 14 kept the rule (docs/auto-battle-plan.md §3.7) and the "finished" card now says why in one line.
  - **Owner question:** should a reload with Auto on *resume* the bout on the mat, still on Auto, instead of finishing it? Today only a reload while the pop-up was watching resumes; a hidden tab, closing the app or a reload marks the save unattended and Auto plays it out (same ending, from the seed; Auto turns pay the 75% share). Resuming would mean telling a reload apart from closing the app (the mat sees both only as the page going hidden, `visibilitychange`), and a player who closes the app mid-bout would then find it waiting unfinished instead of filed. Keep finishing (current), or resume on reload?
- (d) Dojo Record export code leaves out the timesheet and PTO. -> lane 14 (see its PR): exportCode/parseCode in app/career/career.ts carry them; mergeCareers already merges both.
- (e) Ladder grudge matches are advertised as "walk on", but nothing skips them; only route choice avoids them (bug-hunt-8, rules question).

## From lane 02 (Dec 12)
- (f) A hand back in the middle of the player's own turn: Auto finishes that turn, so the ledger counts it as an Auto turn (any turn Auto decided in is Auto's), while Story's handBackReceipt counts it as hand-played. Every decision the player made stays theirs either way (fixed in lane 02); only the turn count for pay differs by at most one turn. Rules question: which count should the receipt use once Story files through fileAutoBout (lane 16)?
  - Lane 16 (owner away): kept today's count, so Story pay is unchanged (digest story-hand-back identical):
    `storyReceipt` credits the turn the player was in at the hand-back to them (app/story/story-bout-play.ts
    `handedBackTurns`). Switching to the ledger's count is deleting that one adjustment; it pays at most one turn's
    Auto rate less per hand-back. Owner call, asked in the lane 16 PR.
  - Owner (Dec 13): keep today's pay. The turn handed back in stays the player's; pinned by
    tests/story/story-takeover.test.mjs ("a hand-back in the middle of the player's own turn ...").

## From lane 17 (Ladder page split, Dec 12)
- (e) follow-up, owner question: should a grudge match be skippable? Today nothing skips one: only the route choice at the fork avoids it, and the page never offers the Grudge sheet's "Skip it" button. Default taken: the copy follows the rule. The one line that still says "walk on" is the `before-rival` stop words in app/ladder/ladder-orders.ts (lane 03's file while it moves the run rules to engine/ladder/), so lane 17 leaves it to lane 03 / the merge desk: "It is off the clock: watch it, fight it yourself, or walk on." -> "It is off the clock: watch it or fight it yourself. Only the route you pick at the fork avoids one." If the owner wants grudge matches skippable instead, it is a rules change (a pass on a rival stop in the run rules) plus the Grudge sheet's existing `onSkip`.
