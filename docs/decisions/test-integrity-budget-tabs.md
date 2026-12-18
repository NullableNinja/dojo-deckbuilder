# Decisions: test integrity, the phone budget opens tabs the player's way (push lane R1)

Folded into docs/owner-decisions.md by the lead at the end of the Dec 17 push.

| ID | Decision | Why |
| --- | --- | --- |
| R1-11 | The phone budget opens each tab by the visible tab or the visible folder select, checks it opened, and fails on an unmeasured page | The lead's ask: `npm run budget -- --routes manual` timed out once the Field Manual swapped its tab bar for a select on phones. ac1d3390 had since made it press the hidden tabs, which no player can do, and nothing checked that the intended tab opened. scripts/lib/open-tab.mjs now presses the tab when it shows, else picks it in the visible select, refuses when neither can, and requires the open tab (aria-selected) to be the one asked for; tests/build/open-tab.test.mjs covers each path. A page the walk could not measure used to be printed and still exit 0; it now fails the run (over budget stays report-only unless --strict). Shown red with the Field Manual's select removed: "no visible tab or select opens "Terms"", 2 pages not measured, exit 1. | Claude (push lane R1) | Done |
