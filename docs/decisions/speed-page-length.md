# Speed lane, page length: decisions (December 2026 push, owner's Phase 3)

Same columns as docs/owner-decisions.md; the lead folds these rows into that log. Scope set by the lead: #quickstart,
#cards, #forge and the #collection tabs; lazy and folded reference content only, no restyling.

| # | Topic | Decision | Who | Status |
| --- | --- | --- | --- | --- |
| P1 | One phone fold | `app/ui/phone-fold.tsx`: a reference block folds behind a summary carrying its heading on a phone (max-width 600px) and shows unchanged on wider screens. Reason: the lead asked for the existing disclosure pattern; every page had its own copy, so this is the Ladder's one-line fold made reusable (tokens only, 44px summary). | Claude (speed lane) | Done |
| P2 | Quickstart folds | Setup folds the starter-deck lesson; Combat folds the attack sequence and the worked example (the formula card stays open); Round folds the selected phase's step list. Setup's tick-list stays open: it is the tab's task, not reference. | Claude (speed lane) | Done |
| P3 | Card Library list page | The list layout shows 12 rows a page (tiles stay 24), with "Show 12 more". Reason: a list row is one line, so 24 rows ran to 3.8 screens for a veteran; 12 keeps the reference page under 2.5. | Claude (speed lane) | Done |
| P4 | Forge recipes | The Forge home folds its recipe list behind "See the recipes" on a phone; the recipes heading stays visible. | Claude (speed lane) | Done |
| P5 | Budget kinds unchanged | Quickstart is measured as a hub (1.5 screens) although it teaches; I did not reclassify it, since that would raise its budget. Asked the owner instead (PR body). | Claude (speed lane) | Open |
