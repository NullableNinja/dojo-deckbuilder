# Story auto-continue: decisions

Rows to fold into docs/owner-decisions.md at the end of the push (branch story/auto-continue; owner decision Dec 21: "Story Auto rolls into the next fight on its own, the same way the Ladder's auto-continue does").

| Decision | Reason | Who | Status |
|---|---|---|---|
| Auto-continue is the Autopilot's fourth mode: Auto-path that also fights routine bouts on Auto | It is one more step down a scale the player already knows: Off, Auto-roll, Auto-path, Auto-continue. It needs Auto-path's die choice to roll from fight to fight without asking, and Story's saved preferences carry it like the other modes. | Claude (story/auto-continue) | Done |
| It stops for an elite or a boss (by bout kind), a story choice, a scene, a level-up, a crossroads and the end of the case | The owner's list. Every stop but the bout kinds is one the Autopilot already makes (the engine's autoPlayStep returns nothing there). Nothing branches on a case or fighter ID. | Claude (story/auto-continue) | Done |
| Crossroads still stop it | The engine's autoPlayStep does not choose a branch, and choosing one would be an engine change. This is a question for the owner in the PR. | Claude (story/auto-continue) | Open |
| Watch view: the Ringside reel at the saved speed, which closes itself ("Carry on") and files as Watch does | The same reel and the same filing as pressing Watch, so Take over, speeds and Skip all keep working. Only the close is automatic, as on the Ladder. | Claude (story/auto-continue) | Done |
| Brief view: the same engine result, filed at once with no reel, as a watch skipped whole | No new pay path: it is Watch's receipt with every turn unwatched, which pays as Skip to result does today. | Claude (story/auto-continue) | Done |
| The Ladder's loop and split stage are not reused; its controls and words are | use-auto-continue.ts and ChainSplit are built around the Ladder's run and Standing Orders. Story keeps its own Autopilot loop and shows the Ladder's three controls in its dock: Watch or Brief, "Stop after this fight" and the run's Merit. | Claude (story/auto-continue) | Done |
| "Stop after this fight" is also in the Watch reel's ticker, and steps the Autopilot back to Auto-path | The reel is modal and covers the dock during a fight. Auto-path keeps the run rolling to the next decision, where the player chooses how to fight. | Claude (story/auto-continue) | Done |
| The run total is the Merit every bout of this run has paid | The Ladder shows the run's Merit. Story's bout results already carry what they paid, so the dock adds them up. | Claude (story/auto-continue) | Done |
| A Ringside reel opens below the pinned Stop bar | The bar moves into any modal so it is never behind an inert page, and on desktop it covered the reel's eyebrow. With Auto-continue the reel is common, so the reel now leaves room for the bar. | Claude (story/auto-continue) | Done |
