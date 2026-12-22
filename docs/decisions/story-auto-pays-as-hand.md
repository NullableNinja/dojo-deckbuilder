# Decisions: Story Mode's Auto pays as by hand (December 2026)

Same columns as docs/owner-decisions.md; the lead folds these rows into the main log. Owner, Dec 22: "you're still
punished for wanting to play the story and focus less on gameplay (auto mode), it's kinda rude. I like auto battle
because I like to pay attention to the story, which if I do that then I get severely penalized."

| # | Topic | Decision | Who | Status |
|---|---|---|---|---|
| SAP-1 | Story Auto pay | A match whose event kind is in `earnRules.autoPlay.handRateEvents` (`story`, `story-mode`, `saga`) pays as if every turn were played by hand: Merit, Tickets and Stubs, the effort bonus, Gold Stars and run XP, watched at any speed, auto-continued, taken over or Quick-filed. The payroll reads the list by event kind (`engine/economy/effort.mjs` `autoPaysAsHand`), never a chapter or fighter id. Quick Duel, the Ladder, Jobs and the Quarterly Review keep their Auto rules. | Owner; lead; Claude (economy lane) | Done in push/story-auto-pay |
| SAP-2 | Level credit | Lead's call (option B′): "Every way pays in full; level progress counts the time you spent watching." Level credit keeps `earnRules.clearance` as the Ladder does (1x in full, 2x half, 4x a quarter, a skipped fight at the unwatched weight), so watching fast or skipping never out-levels playing a minute. Every pacing guard in tests/career/clearance.test.mjs still holds. | Lead; Claude (economy lane) | Done |
| SAP-3 | Story run XP | Quick-file pays the whole of a fight's run XP (`engine/story/package.mjs` `quickFile.xpShare` 0.5 → 1). Quick-file stays for routine fights at 75% odds or better; elites and the boss still go to the mat or Watch. | Owner; lead; Claude (economy lane) | Done |
| SAP-4 | What still limits Story pay | Replays keep `earnRules.storyReplay` (first finish in full, first replay at half, then nothing), and Story stays exempt from the Timesheet. | Claude (economy lane) | Unchanged |
| SAP-5 | Story vs the Ladder an hour | The Dec 13 "just under the Ladder" guard gives way to tonight's owner direction: at the typical Auto mix Story now edges past the Ladder (920 against 904 Merit counted an hour). By hand it stays under (919 against 969). The guard now holds the two within 10% either way. | Lead | Accepted |
| SAP-6 | Words | No "Auto rate" anywhere in Story: Watch and Quick-file read "Full Merit", and one line under the bout card's ways and in the Watch reel says "Every way pays in full; level progress counts the time you spent watching." The mat's Auto pay note, the payroll's level reason and the Field Manual say the same. The words follow the data (`economy.autoMeritShare(event)`). | Claude (economy lane) | Done |
