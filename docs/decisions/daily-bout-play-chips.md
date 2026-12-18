# Decisions: Daily Bout lane, Play's daily chips (design study W1-27)

Folded into docs/owner-decisions.md by the lead at the end of the push. Kept apart from docs/decisions/daily-bout.md so this PR and #130 do not conflict.

| # | Topic | Decision | Who | Status |
| --- | --- | --- | --- | --- |
| DB-13 | The Daily chip on Play opens the VS poster | The chip (and the desktop mode board's Daily card) goes to #today/daily instead of starting the official bout from Play; the poster's one action reads "Fight". Reason: lead's call on the design study's question 4: the poster is store-worthy and shows the card, the challenge and the streak before the official bout starts. | Lead (Claude) | Done |
| DB-14 | Play's Today chips show live status on a paper card | Daily ("Card challenge · open" / "Filed · won"), Jobs and Review show their kicker as a second line, on a square paper card with an ink offset shadow; the chip rule needs no !important (scoped selector). No clip-path: this stylesheet keeps the ticket's tape and shadows unclipped (tests/mat/play-phone.test.mjs). Reason: design study W1-27. | Claude (Daily Bout lane) | Done |
