# Story Auto lane, PR C: the Temp contract files a bout Auto finished in the pop-up

Rows to fold into docs/owner-decisions.md at the end of the push (branch ladder/temp-contract-auto-finish; brief docs/briefs/story-auto-finish.md, "Other modes").

| Decision | Reason | Who | Status |
|---|---|---|---|
| The Temp contract panel files a finished bout as soon as the mat announces it | The mat files nothing for a Temp contract; the panel filed only when it mounted. A bout handed to Auto ("Hand it to Auto and go" returns to #ladder/hiring) and finished in the live pop-up stayed unfiled, and the panel kept offering "Fight bout 1 on the mat", until a remount. Reproduced on main on phone and desktop. The panel now runs the same fileFinishedBout on AUTO_FINISHED_EVENT, which files each bout of a contract once. | Claude (ladder/temp-contract-auto-finish) | Done |
| The panel's save state moves to app/ladder/hiring/temp-contract-return.ts | Filing on mount, watching the record and filing on the mat's finish are one concern, and a test can host it against the real store. | Claude (ladder/temp-contract-auto-finish) | Done |
| The panel moves focus to its heading only from inside the panel or from nowhere | A bout filed while the pop-up shows its result changed the panel's step, and the step change pulled focus out of the pop-up's "See the result". A pick taken in the panel still lands on the new heading. | Claude (ladder/temp-contract-auto-finish) | Done |
| No "playing in the pop-up" state for the Temp panel | Unlike Story's board, the panel is not modal, so it never shuts the pop-up out. A second launch of a bout the pop-up is playing meets the mat's own "One bout at a time" guard. | Claude (ladder/temp-contract-auto-finish) | Done |
