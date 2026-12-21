# Decisions: bosses-v3/prelive

Folded into docs/owner-decisions.md by the lead. IDs are left for the lead to assign.

| ID | Decision | Why |
| --- | --- | --- |
| — | On tablet and desktop, a fighter column holding the team rail is a flex column and its panel takes what the rail leaves (the art row gives the room). | The panel was a full column tall below a 91px rail, so at 1440×900 its Loadout and Combos hung past the clipped arena edge, under the dock (a11y target-size, a V3 pre-live blocker). The rail exists in every Boss Blitz and Tag Team bout, so the fix is the rail's, not the Boss header's. |
| — | Take over opens a handed-off attempt with its own mode, lead and team (`handoffFighters`). | A V3 raid was opened as a Quick Duel naming the lead twice (lead review). The saved setup still decides the bout. |
| — | The landscape memo overlap (C) needs no change after #242. | Re-measured at 844×390 on six deals (two encounters, three seeds): the memo covers neither fighter's info button. |
| — | On a desktop 800px tall or less (a 1280×720 laptop), the opponent's fighter column keeps 52px clear at its foot. | While you answer, the raised hand's action button rises about 40px over the foot of that column, covering the Boss's Loadout (lead: 1280×720 is a common laptop size). |
