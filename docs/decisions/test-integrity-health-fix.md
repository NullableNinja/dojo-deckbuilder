# Decisions: test integrity, health back to green after #125 (push lane R1)

Folded into docs/owner-decisions.md by the lead at the end of the Dec 17 push.

| ID | Decision | Why |
| --- | --- | --- |
| R1-10 | The Story package loop moves out of checkContent into checkStoryPackages | #125 (R1-9) added one line inside checkContent, a function already over the 60-line limit; against the baseline on main at merge time that made `npm run health` fail by one line (5,858 -> 5,859), so CI's verify would fail every PR. The packages loop (and its missing-folder error) is now its own function; checkContent shrinks and health passes with room to spare. Behaviour unchanged: content:check and its tests give the same results. The baseline was not re-recorded (the lead's rule). | Claude (push lane R1) | Done |
