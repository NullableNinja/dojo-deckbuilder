# Battle performance baseline (December 2026)

The owner asked for the game to be "about 25% faster, and smoother and crisper in battle". This page records how the
battle mat performs on `main` before any change, how it was measured, and where the time goes. Every later speed PR
quotes its before and after from the same probe, the same seed and the same machine.

## The probe

`node scripts/measure/battle-perf.mjs` (options in its header). It serves the build with `vite preview` and runs two
profiles:

| Profile | Screen | CPU | Network |
|---|---|---|---|
| phone | 390x844, DPR 3, touch | 4x slower | DevTools "Fast 3G" (562.5 ms RTT, 1.44 Mbit/s) |
| desktop | 1360x900, DPR 1 | as is | as is |

`Math.random` is seeded (`--seed`, default 20261218), so a before/after pair deals and plays the same bout.

- **Load.** First contentful paint, "ready" and time to interactive (ready, pushed past every long task until the main
  thread is quiet for 1 s) for Home and Play. For the mat, the time from tapping Start duel to the face-off's Fight
  button, then quiet. Bytes are the JS and CSS files requested before "ready" (Resource Timing), gzip -9 from `dist/`,
  which is what GitHub Pages sends.
- **Frames.** Every `requestAnimationFrame` gap through one whole Auto bout (attacks, hit reactions, card play,
  shuffles, the scene reveals). We report p50/p95/p99 frame time, frames over 33 ms and over 50 ms, and dropped frames
  (each gap's 16.7 ms frames beyond the first). Long tasks and Long Animation Frames split script time from style,
  layout and paint.
- **Input.** Five taps on playable hand cards; each is timed from `pointerdown` to the end of the next frame.
- **Memory.** JS heap and DOM nodes after a forced GC, after each of 10 Auto matches at 4x speed, all in one document
  ("New bout" after each result), so a leak shows as growth.

Caveats:
- The container has no GPU, so Chromium rasterises in software. Desktop frame times are dominated by raster on a
  1360x900 surface (the main thread is nearly idle there), so the desktop numbers over-state what a real desktop sees.
  They still move with paint work, which is what the fixes reduce.
- Frame gaps come in 16.7 ms steps, so p95 can jump a step between identical runs (66.7 and 83.3 ms on desktop). Dropped
  frames and long-task time are the steadier numbers.

## Baseline (main @ 46d8c52e, seed 20261218)

### Phone (mid-range profile)

| Load | FCP | Ready | TTI | JS (gzip) | CSS (gzip) |
|---|---:|---:|---:|---:|---:|
| Home | 5,708 ms | 5,913 ms | 5,913 ms | 307.0 KB | 78.1 KB |
| Play | 14,040 ms | 14,567 ms | 14,567 ms | 832.7 KB | 96.7 KB |
| Mat (Start duel → Fight) | | 10,641 ms | 10,641 ms | +313.9 KB | +81.9 KB |

- **Frames** over a 176 s Auto bout: 9,534 frames, p50 16.7 ms, **p95 33.3 ms**, p99 66.6 ms, max 850 ms. 275 frames were
  over 33 ms and 131 over 50 ms, with **1,035 dropped frames**.
  - 100 long tasks: **8,850 ms**, of which 3,850 ms blocking.
  - 191 long animation frames: 14,281 ms, of which script 10,863 ms and style+layout 376 ms.
- **Tap to next frame**: p50 **105.4 ms**, p95 118.6 ms.

### Desktop

| Load | FCP | Ready | TTI | JS (gzip) | CSS (gzip) |
|---|---:|---:|---:|---:|---:|
| Home | 380 ms | 415 ms | 415 ms | 544.1 KB | 91.4 KB |
| Play | 296 ms | 491 ms | 491 ms | 854.3 KB | 99.8 KB |
| Mat (Start duel → Fight) | | 608 ms | 608 ms | +331.7 KB | +81.9 KB |

- **Frames** over a 95 s Auto bout: p50 16.8 ms, p95 83.3 ms (66.7 ms in an identical run), p99 100.1 ms. 745 frames were
  over 33 ms, with **2,639 dropped frames**.
  - 1 long task (185 ms).
  - 353 long animation frames: 27,667 ms, of which script 1,940 ms. The rest is raster.
- **Tap to next frame**: p50 32.2 ms, p95 52.2 ms.
- **Memory over 10 matches**: heap 22.07 → 25.58 MB (**+3.5 MB**). DOM nodes 2,506 → 2,678, but they swing by about 600
  between matches, so the heap is the signal.

## Where the time goes

A CPU profile of the phone bout (90 s, sourcemapped build), by self time:

| Self time | What |
|---:|---|
| 27.0 s | "(program)": native rendering work, mostly style, layout and paint |
| **3.9 s** | **`getBoundingClientRect`, all from `app/cards/use-card-motion.ts`** |
| 2.0 s | React reconciliation (react-dom) |
| 0.7 s | `engine/game-clone.mjs` (state copies) |
| 0.7 s | GC |
| 0.4 s | `engine/game.mjs` |

Hot spots, in the order to fix them:

1. **Card motion forces a layout on every render.** `useCardMotion` runs a layout effect after every render of the
   match table, and it reads `getBoundingClientRect` on every card to remember where each card sits. That is a forced
   synchronous layout before each paint, many times a second, although cards only move when a zone changes (a draw,
   a play, a discard). Fix: diff and measure only when a zone's cards change.
2. **Paint-heavy animations.**
   - Status overlays loop forever while animating `top`, `left`, `height` and `box-shadow` (`app/mat/arena-card-fx.css`),
     and the HP bars have endless shine and wave loops (`app/mat/hp-bar.css`). Each loop repaints its area every frame for
     the whole bout.
   - Fix: animate `transform` and `opacity` only, or stop the loops after a few cycles. The mobile lane owns the mat HUD
     layout, so this is coordinated with it.
3. **Whole-mat re-renders on every engine event.** React reconciliation is 2 s, and the effects that hang off each
   render (item 1) multiply it. Fix: memoise the hand and the HUD, and batch engine events into one update per frame.
4. **Route bytes.**
   - On a phone, Play asks for 833 KB of JS before it is ready, and the mat adds another 314 KB.
   - On desktop, Home pulls the whole card catalog (`cards-*.js`, 157 KB gzip) among its lazy sections before it is
     ready.
   - Fix: split what Play and Home need for their first screen from the catalog and the rules runtime.
5. **Memory** grows about 0.35 MB per match over 10 matches. It is small, but it is steady. To check: listeners and
   ghosts left behind by finished bouts.

## Targets

At least 25% better than this baseline on each headline number, with nothing else worse:

- mat p95 frame time and dropped frames (phone);
- tap to next frame (phone p50 105 ms → ≤ 79 ms);
- mat time to interactive (phone 10.6 s → ≤ 8.0 s);
- route bytes: Play (phone) 833 KB → ≤ 625 KB, and mat +314 KB → ≤ 235 KB.
