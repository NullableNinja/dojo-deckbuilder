# Decisions: the run's big moments hand back on Standing Orders (Ladder lane, owner-path pass #1)

The lead's brief: big moments hand back by default, even on orders. The floor boss and rare finds become one-tap
choices where the chain stops, and a Standing Orders switch, "Let orders decide everything" (default off), keeps fully
hands-off play.

No rules, reward or pay change. A boss fought by hand or a rare find picked by hand is the same bout or take a person's
tap has always made, filed through the same calls (`fightBoutByHand`, `takeByHand`), so it pays and counts as it does
today.

| Decision | Reason | Who | Status |
| --- | --- | --- | --- |
| The big moments are two existing stop rows, `before-boss` and `rare-find` in `autoContinue.stops` (content/field-test.json), now `default: true` and marked `bigMoment: true`. | The brief names the floor boss and rare finds. Both rows already existed (default off), so the change is two defaults plus a marker, read on the orders' generic path. Elites stay off by default: the brief does not name them. | Ladder lane | Built |
| Elite fights stay off by default: no hand-back before an elite on orders; players can switch the stop on in Standing Orders. Only the floor boss and rare finds are big moments by default. | So the chain stays calm: a big moment is rare by design. | The lead, Dec 23 | Decided |
| The "floor boss's reward pick" is read as the boss hand-back: "Fight it yourself" or "Auto-continue" (send your agent in). | A floor boss's prize is dealt, not picked (`spoils` in engine/ladder/run.mjs deals it from the boss Case's `prize`), so there is no reward choice to hand back. The choice the player has at a boss is who fights it. | Ladder lane; the lead decided Dec 23: the prize stays dealt, no rules change | Decided |
| A rare find's offers sit in the stop card under its heading, fanned on a phone where one tap takes, as "Ask me on boons" does. Data: the row's `offersAt: "boon"`, read by `offersHandedBackAt`. | One tap, in thumb reach, reusing #381's card. `validateAutoContinue` checks `offersAt` as it checks `askAt`: only a free offer stop. Auto-continue still passes a rare find (it is not a "Your call" stop): pressing it lets the orders pick. | Ladder lane | Built |
| Any stop card handed back before a bout has a "Fight it yourself" button (primary), beside Auto-continue, unless a hand bout is already paused (that resumes from its own panel). | The boss is the brief's case, but HP below the line, an elite, new ground and a full Timesheet all leave a bout ahead too; one rule (`isFight` of the stop) serves them all, never a stop's name. The Auto-continue label stays, so the stop words ("press Auto-continue to send your agent in") still match. | Ladder lane | Built |
| "Let orders decide everything" is data (`autoContinue.decideAll`: label, text, `default: false`) and one field on the orders (`decideAll`). While on, `stopOn` reads every optional stop as off; the always-on stops (run over, new ground, a full Timesheet, a choice the orders cannot answer) still hold. | One switch for fully hands-off play, without forgetting the player's own toggles: they stay saved, greyed, for when the switch goes off. The incident order "Ask me" is a choice row, not a stop, so it still asks. | Ladder lane | Built |
| Orders saved before this keep their own stop settings: a player who saved with the boss stop off keeps it off. | Owner rule: saves can break, and no save migration work. New players and cleared saves get the new defaults. | Ladder lane | Built |
| The whole-run equivalence digests (tests/equivalence/ladder-auto-styles.test.mjs) keep the big moments off, so they stay byte-identical. | They measure whole runs on orders. With the boss stop on, each run would stop at the first floor boss and the digests would cover one floor instead of seven. | Ladder lane | Built |
