# Decision: reels readable at 2x and 4x (owner priority C)

Auto players watch reels at 2x and 4x. The lead asked whether a viewer can still tell who hit whom and for how much, and
for a floor on anything on screen under about 180 ms at 4x, without adding time. Measured first, 22 December, on a
390×844 phone with motion on: every animation frame of a real reel sampled, and per strike the time its damage number
was readable (opacity 0.6 or more).

**Before and after**, measured the same way on main (b6dd1071) and on this change. Readable time is interpolated
between frames, so a dropped frame does not cut it short. The Story rows open a saved run parked at a fight with Auto
watching every fight (A11y's route, scripts/check/reel-watch.mjs on #501), so they are the same bouts each time.

| Reel | Speed | Strikes | Before: readable ms (min, median, max) | Before: never readable | After: readable ms | After: never readable |
|---|---|---|---|---|---|---|
| Ladder stop reel, 3 reels | 4x | 25 / 32 | 0, 0-86, 187 | 13 | 276, 290-306, 320 | 0 |
| Story Ringside, 3 runs | 4x | 40 / 41 | 0, 0, 103 | 27 | 240, 305-307, 309 | 0 |
| Ladder | 2x | 5 / 8 | 104, 353, 553 | 0 | 293, 327, 329 | 0 |
| Story Ringside | 2x | 10 / 10 | 120, 153, 403 | 0 | 293, 296, 330 | 0 |

The lead's floors: 180 ms at 4x, 220 ms at 2x. At 1x the number was already readable for 433 to 666 ms and is unchanged. With reduced motion at 4x the number is drawn
still and stays 299 to 533 ms (Ladder).

The attacker's lunge read at every speed: in every measured strike it moved toward the opponent, about 44 px (26% of a
161 px column), never the wrong way. There are no separate hit sparks; the damage number is the hit's label.

**Why the numbers vanished at 4x.** The number was drawn only while its strike was on stage, about 145 ms from contact at
4x. Its 0.9 s pop was not scaled to Ringside's speeds (only the older 2x toggle shortened it), so it was still in its
fade-in (its first 180 ms) when the next beat removed it, and the 70 ms hit-stop, also unscaled, delayed its start by half
that window.

| ID | Decision | Why |
|---|---|---|
| GS-49 | **The number stays for a floor, past the next beat.** A damage number stays on stage at least 520 ms after it lands (`POP_KEPT_MS`), each for its own floor, even once the next beat has started. When two are up on one fighter at once, the older is lifted above the newer (about one and a half lines), so it never hides it. Nothing waits for a number: no beat, reel or Auto-continue chain is any longer. | Readable without adding time; overlapping the next beat is allowed, delaying it is not, and the newer hit must stay legible (lead). |
| GS-50 | **Its pop scales with speed, with a floor.** The pop plays in 0.9 s divided by the playback rate, never shorter than 420 ms (`POP_SHORTEST_MS`), in the reels and the pop-up alike. That is about 330 ms readable at 4x by its keyframes. | The 180 ms floor, with room. |
| GS-51 | **The ordinary hit-stop scales with speed** (70 ms divided by the rate), as the finishing blow's does (GS-44). Beat lengths are unchanged; only where the freeze sits inside the beat moves. | At 4x a fixed 70 ms was half the window a number had. |
| GS-52 | **Reduced motion.** With motion off the number is drawn still, with no pop, for the same floor; there is no lunge, as before, and the caption says who hit whom. | The project rule; the floor helps a still number just as much. |
