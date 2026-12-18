# Decisions: mobile/w1-02-guard-primary

Folded into docs/owner-decisions.md by the lead at the end of the Dec 17 push.

| ID | Decision | Why |
| --- | --- | --- |
| Mobile-35 | When a legal guard is in hand on the computer's turn, the dock leads with guarding: one legal guard reads "Guard with <card>" and commits it; several read "Choose a guard" and lift the first so the player confirms or picks another. "Take the hit" becomes the secondary button | Design study W1-02: the only ember button was "Take the hit" even with a legal Guard in front, and guarding needed a hidden tap. Presentation only: the same commit and select paths the hand already uses; the game never picks a card for the player when there is a choice (several guards only lift one). One rule (`app/mat/guard-choice.ts`) serves the phone dock and the table's action pill. |
| Mobile-36 | HP loss in a preview reads ▼ (was ▲) | ▲ read as a gain. |
| Mobile-37 | On the phone mat an incoming strike owns the rail; the Scene chip steps aside while it shows | The two stacked over the incoming card's name ("ody Kick"). |
| Mobile-38 | Sideways, the dock's two buttons share its column equally | With a guard leading, "Take the hit · N damage" was squeezed to ~84px and cut at 844×390; equal halves read in two or three lines. |
