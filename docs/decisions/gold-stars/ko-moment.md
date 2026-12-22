# Decision: the K.O. moment (owner priority C)

The finishing hit of a watched bout should read as a finish before the payoff strip (reel-payoff.md) says what it
earned. It is built from what the reel already has: the hit-stop on contact and the heavy-hit shake (app/mat/impact.ts),
the slowed finishing strike (`KO_SLOW`), the "K.O.!" hold (`KO_HOLD_MS`), the HP bar's manila trail and the paper foley.
Lead brief, 22 December.

| ID | Decision | Why |
|---|---|---|
| GS-43 | **One shared piece: the reel's stage.** Everything below lives in `BoutReel` (app/mat/bout-reel-stage.tsx) and its stylesheet, which Story Ringside, both Ladder reels, the floating pop-up (and Watch it back and the Quarterly Review's reels) all draw. The stage knows the finishing blow by itself: a strike that lands and leaves its target at 0 HP. Nothing is keyed on a mode, a card or a fighter. | The same K.O. wherever a bout plays itself. |
| GS-44 | **A longer freeze on the finishing blow: 120 ms at 1x** (every other hit keeps its 70 ms), divided by the playback rate: 60 ms at 2x, 30 ms at 4x, in the reel and in the pop-up alike. The freeze is taken from the finishing strike's own beat, which is already 1.6 times as long, so no beat, no reel and no watched-seconds plan gets longer. | The brief: about 120 ms, scaled down at speed, adding no time. |
| GS-45 | **The last chip.** On the finishing blow, the slice of the loser's HP bar that the blow took breaks off as a paper chip: it lights in the action colour on contact, then drops and fades below the bar (about 0.45 s, after the freeze) while the manila trail drains behind it as it does for any hit. The bar itself reads empty at once, as the HP number does. | The bar is the thing a player watches; the chip makes the last hit visible on it. |
| GS-46 | **The stamp lands with one paper thud** (the foley's `stamp`, a rubber stamp on a desk), timed to the stamp's landing in its own animation. It is the only sound added; the knockout's drawer-slam and bell stay where they are, on the K.O. word. Through `playFoley`, so it follows the player's sound setting and a hidden page plays nothing; never the only feedback (the stamp is drawn). | The brief: one thud, through the existing sound system, guarded. |
| GS-47 | **Reduced motion: just the stamp.** With motion off (the system setting, the in-app setting or the reel's still mode) there is no freeze, no shake and no chip, and, as for every reel sound, no thud: the bar empties and the stamp is drawn in place. The K.O. word's hold stays, as it is a pause, not a motion. | The project rule. |
| GS-48 | **No time added to Auto-continue.** The freeze lives inside the finishing beat (GS-44) and the chip and thud play inside the existing K.O. hold and stamp; the reel still closes 1.4 s after the stamp. | The brief. |
