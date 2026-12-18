# Job Board W2-09 lane: decisions

Rows to fold into docs/owner-decisions.md at the end of the push (branch jobs/w2-09-shows-what-it-pays, design study W2-09).

| Decision | Reason | Who | Status |
|---|---|---|---|
| Job Board W2-09: the tally says what a full board pays | The hero's "0 of 3 daily jobs" tally adds "Full board: <reward>", read from the full-board idea rule in content/packs.json through job-pay.ts (FULL_BOARD_BONUS). Nothing is hardcoded, so the economy lane's change from a Ticket Stub to a Booster Ticket (#126) shows up here without a code change. The line hides when the rule pays nothing. | Claude (jobs/w2-09-shows-what-it-pays) | Done |
| Job Board W2-09: the punch card is always in view | The ten-hole punch card moves out of the closed records fold into the hero as one strip (label, ten holes, "0/10 · full card: <prize>", the prize from content). The fold keeps the contract ledger and client trust, renamed "Contract ledger". | Claude (jobs/w2-09-shows-what-it-pays) | Done |
| Job Board W2-09: rows fill the panel; the picker is framed everywhere | The board's 880px cap goes, so rows use the panel's width on tablet and desktop. "Taking jobs as" is the phone's framed row (label beside the picker) at every width, capped at 520px on wide screens. | Claude (jobs/w2-09-shows-what-it-pays) | Done |
| Job Board W2-09: Swap keeps window.confirm | The optional paper toast is not used: the shell's toast rule says a toast is never the only way to an action, and a confirm toast would be. The wider gap before Swap (10px) is in. | Claude (jobs/w2-09-shows-what-it-pays) | Done |
