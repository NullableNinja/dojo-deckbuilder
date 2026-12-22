# Decisions: Story replay pay is counted per fight, across runs (December 2026)

Same columns as docs/owner-decisions.md; the lead folds these rows into the main log. Lead's call (Dec 22, the owner
delegated it), ahead of Story's watched Auto counting in full at 2x.

| # | Topic | Decision | Who | Status |
|---|---|---|---|---|
| SSP-1 | Per-fight replay pay | Each fight of a Story chapter (its slot: the lap, the board tile or the run's nth event fight, and the kind) pays its Merit at `earnRules.storyReplay.slotShares` `[1, 0.5, 0]` by its pays so far, across runs, won or lost; Tickets and Stubs on its first pay only. The chapter's finishes share (`meritShares`) still applies, and the lower of the two wins. First-time pay is unchanged. Engine: `engine/story/bouts.mjs` names the slot on the bout; `engine/economy/story-replay.mjs` prices it; the career keeps `storySlots` beside `storyFinishes`. | Lead; Claude (economy lane) | Done in push/story-slot-pay |
| SSP-2 | Saves | Already-paid fights can't be derived from receipts (the career keeps the last 100, with no chapter or fight), so counting starts fresh: nobody is zeroed, and a career without Story fights saves byte-identically (the save round-trip digest is unchanged). A two-device merge keeps the larger count per fight. | Claude (economy lane) | Done |
| SSP-3 | Story's total level credit | `scripts/measure/story-credit-measure.mjs` plays every chapter on 12 seeds and prices each fight slot met as a won hand bout, full plus half. Live today (2 arcs, 8 chapters): at most 27,116 Merit counted, 64.9% of the top Clearance Level's 41,750; one play-through 11.5%. Every act including coming-soon (144 chapters): at most 2,149%; one first play-through 271%. Sent to the lead with options for the level-credit cap before 2x counts in full. | Claude (economy lane) | Open for the lead |
