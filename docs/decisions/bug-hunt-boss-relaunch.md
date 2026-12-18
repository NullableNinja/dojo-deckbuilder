# Decisions: fix/boss-relaunch-rules (bug hunt, lane L13)

Folded into docs/owner-decisions.md by the lead at the end of the push. From the lead's review of the Bosses V3 stack (P3, P4).

| ID | Decision | Why |
| --- | --- | --- |
| BH-BR-1 | A coached Quarterly Review attempt stores the Boss rules revision it was dealt (`bossRevision: 3` for the raid, none for the Quick Duel); a saved attempt deals by that, a new one by the V3 switch | Flipping the switch while an attempt was paused dealt the other game on resume, so its damage counted on other rules. An attempt saved before this build has no revision and resumes as the Quick Duel (saves may break). |
| BH-BR-2 | One helper, `launchFromSave` (app/play/launch-from-save.ts), builds every relaunch from a save: the result reopened after a reload, a redo and the Quarterly hand-off | Each path copied the setup by hand and dropped the Boss fields, so a rematch dealt a random first-revision ladder under the same event id. One list of carried fields means a new field is added once. |
| BH-BR-3 | The engine factory throws for `bossRevision` or `bossEncounters` on a mode with no Boss seat, and for a revision other than none, 1, 2 or 3; revision 1 plays the original rules | It used to deal a plain duel silently, and any unknown revision went to the V2 game, which then threw a less clear error. |
| BH-BR-4 | `handoffFighters` is removed | `launchFromSave` replaces it; its test asserted the old fields. |
