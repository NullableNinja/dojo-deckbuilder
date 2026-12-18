# Clean code lane: decisions (PR 5)

Rows to fold into docs/owner-decisions.md at the end of the push.

| Decision | Reason | Who | Status |
|---|---|---|---|
| Clean code lane, PR 5: the fight log leaves mat-view.ts as a table of line-makers | app/mat/mat-view.ts was 613 lines (one of the 21 files over 500). The fight log moves to app/mat/fight-log.ts, and its 62-line `switch` over event types becomes EVENT_LINES, one line-maker per event type, built from one LogWords set (name, verb, possessive). The capitalised possessive that was spelled `possessive(x).replace(/^./, ...)` twelve times is one `Possessive`. A seeded comparison of old and new over 150 games (both printings, three formats, both seats, 25 event types) gives identical entries. Also: FaceOff's two near-identical fighter figures become one FaceOffFighter and its timers useConversationPacing; the pack ceremony's reading state becomes useReading. fighter-sprite.tsx's long hooks are left: their frame timing needs its own careful pass. | Claude (clean-code lane) | Done |
