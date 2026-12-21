# Mobile lane: W1-28 follow-up, the "Your choice" chip and one End turn label

The dock words themselves shipped in #341 (Screens, M2). This is what #341 did not cover.

| ID | Decision | Why |
| --- | --- | --- |
| Mobile-84 | The phase word reads CHOICE, not REACTION, when the open choice is your own card's (Wild Swing's pick, a scene's On Reveal). Reactions are defense, reaction, reversal and incoming-attack-choice. `matPhase` is unchanged; only the word shown (`phaseWord`) changes, on the phone top bar, the desk pill, the arena seals and the Auto layer. | `matPhase` maps every pending choice of yours to the defense window, so the chip said "Your reaction" during your own turn. Changing `matPhase` would move the dock, the desk view and the pill keys. |
| Mobile-85 | End turn has one accessible name on the phone dock and the desk (`END_TURN_WORDS`); the phone dock's own rename is gone. The decision panel says "Upgrade or end the turn". | One button, one name, wherever it is drawn. |
