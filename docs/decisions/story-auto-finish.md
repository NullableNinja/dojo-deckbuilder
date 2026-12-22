# Story Auto finish lane: decisions

Rows to fold into docs/owner-decisions.md at the end of the push (branch story/auto-finish-board; brief docs/briefs/story-auto-finish.md).

| Decision | Reason | Who | Status |
|---|---|---|---|
| The board files a bout the pop-up finished as soon as the mat announces it | The board filed only when it mounted, so a bout handed to Auto and finished in the live pop-up kept its bout sheet until a reload. It now takes the stored Saga in on AUTO_FINISHED_EVENT, but only when this run's bout has a noted result, and through the same filing door (fileBoutResult, idempotent per bout key). No "Updated from another tab" toast for it. | Claude (story/auto-finish-board), patch by the lead | Done |
| While the pop-up holds a Story bout, the board's sheets and Autopilot wait | The board's sheets are modal dialogs. Over the non-modal pop-up they shut it out: Take over and Done could not be pressed (reproduced on phone and desktop), and the bout sheet offered "Fight it myself", a second launch of a bout already playing. The hold lasts while the pop-up plays the bout and while its result card is up (until Done). The dock says why: "Playing in the pop-up…", then "Bout filed. Press Done in the pop-up to carry on." | Claude (story/auto-finish-board) | Done |
| The hold is read from the records, not the pop-up | The board reads the mat's saved duel (marked `reel`, Story's event kind) and the finished-bout card record, so the Story board's bundle does not load the pop-up or the engine. Only Story bouts hold Story's board. | Claude (story/auto-finish-board) | Done |
| The mat announces Done (FINISHED_PUT_AWAY_EVENT) | Nothing told a page when the result card was put away. clearFinishedAway now fires one window event, so the board knows when to carry on. No pay, rules or filing change. | Claude (story/auto-finish-board) | Done |
| Other modes' bouts in the pop-up do not hold Story's board | Out of this lane's scope. Any page that opens a modal dialog over the pop-up shuts it out the same way; reported to the lead as a cross-mode finding. | Claude (story/auto-finish-board) | Open |
