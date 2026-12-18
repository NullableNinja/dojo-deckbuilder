# Decisions: improvement process, pass 2 (December 2026)

Same columns as docs/owner-decisions.md; the lead folds these rows into the main log.

| # | Topic | Decision | Who | Status |
|---|---|---|---|---|
| IP2-B1 | Pass and play defense default | Pass and play defaults to standing orders ("Quick defense": each fighter blocks with their best Defense, so the phone stays with the attacker). The Fight a Friend slip shows a labelled "Defending" choice with two 44px radio rows, so the players can switch back to "Hand it over" (ask); both seats share the choice, and the slip remembers it. The same resolver path postcards use; no engine change. | Claude (L15 improve, pass 2) | Accepted by the lead |
| IP2-E5 | Pass and play handoff, Rematch and slip (P2-05, P2-07) | The handoff holds the shell from the move's own click (app/play/handoff-hold.ts), so a scene change opens after "I'm …, show my hand", for the player holding the device. Rematch starts the same fighters, names and table on a new deal straight away. The last slip (names, fighters, Escalate, Defending) is a setting record, `paper-fu-pass-and-play-slip-v1`; Player 2's name starts empty with a placeholder. | Claude (L15 improve, pass 2) | Done in improve/p2-pass-and-play |
