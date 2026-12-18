# Decisions: improvement process, pass 1 (December 2026)

Same columns as docs/owner-decisions.md; the lead folds these rows into the main log.

| # | Topic | Decision | Who | Status |
| --- | --- | --- | --- | --- |
| IP1-A1 | Card Dossier over a mat | The Dossier holds exactly one history entry over whatever address the mat had (#play/quick-duel, #play/friend, #fundamentals): opening pushes, turning to another card replaces, closing in place (×, backdrop, Escape) steps back, and Back closes it on the mat. Same rule as the Desk and ID card (app/mat/card-route-history.ts). Forward after Back re-enters the #cards deep link and opens the Card Library; the match is kept on hold. | Claude (L15 improve, pass 1) | Done |
| IP1-A2 | Input after the knockout | The mat's whole `<main>` is `inert` from the K.O. until the result takes over (at most 0.9 s, 0.4 s under reduced motion), so a stray tap cannot open a card, a sheet or Leave over the knockout. The final hit still plays; Auto's inline "finished" card stays usable. Other mat sheets (fight log, Loadout, Combos) still hold no history entry; wiring them through useBackCloses is a follow-up. | Claude (L15 improve, pass 1) | Done |
| IP1-A3 | Close then reopen within one task (review should-fix) | Closing counts its own pending step back; a card opened before that step lands takes its entry one task after the step, read from what the Dossier shows (even the same card, which changes nothing on screen), so the router reads the mat address first and the mat stays mounted. Probed at 0 ms and 50 ms gaps, light and dark: the card shows over a live mat and Back returns to #play/quick-duel. | Claude (L15 improve, pass 1) | Done |
