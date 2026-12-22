# Decisions: Story Mode's Auto pays as by hand (December 2026)

Same columns as docs/owner-decisions.md; the lead folds these rows into the main log. Owner, Dec 22: "you're still
punished for wanting to play the story and focus less on gameplay (auto mode), it's kinda rude. I like auto battle
because I like to pay attention to the story, which if I do that then I get severely penalized."

| # | Topic | Decision | Who | Status |
|---|---|---|---|---|
| SAP-1 | Story Auto Merit | A match whose event kind is in `earnRules.autoPlay.handRateEvents` (`story`, `story-mode`, `saga`) files as if every turn were played by hand: Merit, Tickets and Stubs, the effort bonus and level credit. Watch at any speed, Quick-file and a take-over all pay the hand rate. The payroll reads the list by event kind (`engine/economy/effort.mjs` `autoPaysAsHand`), never a chapter or fighter id. Quick Duel, the Ladder, Jobs and the Quarterly Review keep their Auto rules. | Owner; lead; Claude (economy lane) | Done in push/story-auto-pay |
| SAP-2 | Story run XP | Quick-file pays the whole of a fight's run XP (`engine/story/package.mjs` `quickFile.xpShare` 0.5 → 1). Quick-file stays for routine fights at 75% odds or better; elites and the boss still go to the mat or Watch. | Owner; lead; Claude (economy lane) | Done |
| SAP-3 | What still limits Story pay | Replays keep `earnRules.storyReplay` (first finish in full, first replay at half, then nothing), and Story stays exempt from the Timesheet. Nothing else is discounted. | Claude (economy lane) | Unchanged |
| SAP-4 | Words | The bout card no longer says Watch and Quick-file use an Auto rate: every way in reads "Full Merit rate". The mat's Auto pay note for a Story bout says Auto earns the same as playing yourself. The words follow the data (`economy.autoMeritShare(event)`), so a mode added to the list reads the same. | Claude (economy lane) | Done |
