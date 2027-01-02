# Decisions: Standing Orders presets, Careful, Steady and Push

The lead's spec (Jan 2; mechanics only, from the competitor notes, in our own words): the Standing Orders sheet gets
three presets.

- **Careful** stops at elites, at every choice it could ask, and below half HP.
- **Steady** is today's orders, unchanged.
- **Push** stops only at the always-on stops, floor bosses and forks, and below a quarter of HP.

The preset is remembered per save, and every stop says in one line why it stopped. A preset changes only where
auto-continue stops: never pay, odds, difficulty or a choice the orders make. Story's Autopilot gets the same three
names in a later PR, mapped to its own stops.

| Decision | Reason | Who | Status |
| --- | --- | --- | --- |
| **PO-1.** The presets are data: `autoContinue.presets` in content/field-test.json. Each preset has a label, a line, `hpLine`, `hpWords` and an on/off for every `autoContinue.stops` row. The engine (engine/ladder/order-presets.mjs) reads the rows and never names a preset. | Canonical data plus a generic reader (AGENTS.md rule 9). `validatePresets` fails the load when a preset misses a row or names one that doesn't exist. | Lead; Story lane | Built |
| **PO-2.** Steady is the default. It must equal each row's `default` and `autoContinue.hpLine` (40%), and the validator enforces that. | So Steady is today's orders byte for byte. The existing stop tests, the equivalence digests and Ladder pay stay unchanged at Steady. | Lead | Built |
| **PO-3.** Careful switches every stop row on and stops below 50% HP. Push keeps `hp-line`, `before-boss` and `fork`, and stops below 25%. The always-on stops (run over, new ground, a full Timesheet, a choice the orders cannot answer) stay on in every preset. | The lead's bundles, read over the existing rows. "Every ask" in Careful is the "Your call" boon stop plus the fork, rare-find and grudge stops. The orders' own "Ask me" choice options are choices, not stops, so a preset leaves them alone. | Lead | Built |
| **PO-4.** A preset's HP line is used only by the `hp-line` handoff (`belowStopLine` in the fight rules). The orders' choices (heal at a find, the safe incident answer, the fight route at a fork) keep `autoContinue.hpLine`. | "Only where it stops." A test plays whole seeded runs on Steady and on Push, carried on through each stop, and they take the same steps. Careful also matches Steady when the orders decide everything: its boon stop holds for the player every time, so a carried-on run can't pass it. | Story lane | Built |
| **PO-5.** The preset is saved with the orders (`orders.preset`, in the save's orders record), so each save keeps its own. An unknown or missing id reads as Steady. Switching a stop by hand keeps the preset's HP line and marks the set "(edited)". | "Remembered per save" is the orders record's existing save key. Orders saved before presets keep their own stops and read as Steady (saves can break; no migration). | Story lane | Built |
| **PO-6.** Every stop card shows one line of why it stopped, over its heading, for example "Stopped: an elite ahead" or "Stopped: HP under half". The HP line is in the preset's words. The heading that takes focus is described by that line (`aria-describedby`), so a screen reader hears both. | The lead's spec. The line sits over the heading so a "Your call" pick stays right under the heading (the stop card's thumb-reach rule). The words live with the stop words in engine/ladder/orders.mjs (`STOP_WORDS[reason].why`, `whyStopped`). | Story lane | Built |
| **PO-7.** The presets are the sheet's first row, "How often it hands back", right under the header, as radio cards at the 44px minimum. They use the sheet's existing option style, so both themes, focus rings and reduced motion follow the sheet's. | No new component or token. The phone-first sheet layout is unchanged; the row is one more fieldset. | Story lane | Built |
