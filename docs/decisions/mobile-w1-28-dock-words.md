# Mobile lane: W1-28 dock words

| ID | Decision | Why |
| --- | --- | --- |
| Mobile-84 | The dock says what the press does: "Start attacking →" (Initiate), "Done · Upgrade →" (Yell; "Skip · Upgrade" while a card is lifted), "End turn" (Ascend). One label on desk and phone; the phone dock's own "finish" rename is gone. | "Proceed to Yell" names a rules phase a new player has not learned yet. The press means "stop preparing, start attacking" or "stop attacking, go shop". |
| Mobile-85 | The rules terms stay where rules are taught: PHASE_HELP, the phase steps chip (Prep / Attack / Upgrade), and the aria-labels ("Start attacking: move on to Yell", "End turn: Hide puts your hand away and draws a fresh one"). | A player can still learn that the press moves to Yell, Ascend or Hide, and screen readers hear both. |
| Mobile-86 | No auto-advance. Pressing stays the only way to change phase. | The brief said so; an automatic move would take a choice away. |
| Mobile-87 | The phase word reads CHOICE, not REACTION, when the open choice is your own card's (Wild Swing's pick, a scene's On Reveal). Reactions are defense, reaction, reversal and incoming-attack-choice. `matPhase` is unchanged; only the word shown (`phaseWord`) changes. | `matPhase` maps every pending choice of yours to the defense window, so the chip said "Your reaction" during your own turn. Changing `matPhase` itself would move the dock, desk view and pill keys; the word is the bug the player sees. |
| Mobile-88 | The first-match tour, first-turn drill and story-mode probe use the new words. | They quote the button; a tour that names a button that isn't there teaches nothing. |
