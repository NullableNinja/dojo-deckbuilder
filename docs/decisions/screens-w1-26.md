# Decisions: screens/w1-26-task-dots (design study W1-26)

Folded into docs/owner-decisions.md by the lead at the end of the Dec 17 push.

| ID | Decision | Why |
| --- | --- | --- |
| SN-22 | The Thumb Tab's task dot sits on the tab's icon (`.shell-tab-icon`), never beside the label, at every width; a folder tab's dot sits inline at the end of its label. | Dots drifted about 40px from wide tabs' icons and landed on labels ("DAIL●"). |
| SN-23 | Packs waiting show once, as a brass count on the tab that owns the Collection (CARDS), found from the place list; the Field Agent badge's orange ticket dot is removed (its label still says how many). Packs are not added to the open-tasks table. | One mark per destination; packs are lasting state, not today's work, so they stay out of the app badge and the daily reminder that table also feeds. |
| SN-24 | Home's Quarterly Review and Job Board tiles drop their dots: their captions already say "N attempts left" and "N of M open". The Daily Bout and Story tiles keep theirs. | The study: none on tiles whose caption already says the state. |
| SN-25 | Settings' "Saved on this device" shows a brass check, not the ember dot. | Ember means "something to do"; saved is settled. |
