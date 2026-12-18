# The mat's first frame, split from the rest (plan)

Speed lane, December 2026. The lead's item 2: load what the mat needs for its first frame (board, hand, HUD) first,
and the rest after first paint or first idle, so **mat ready** (Start duel tapped → the Fight button, then quiet) moves
toward −25%. Code only (JS and CSS chunks). Images (priorities, the off-screen hold, the pose warm-up) belong to the
sprites lane (`scripts/measure/mat-images.mjs`); the two stack and are measured with the same seed, one change at a time.

## Where it stands

Phone profile (390x844 DPR 3, CPU 4×, Fast 3G, HTTP/2 + gzip), main after #289: mat ready **4.36 s** (baseline 4.33 s),
**315.4 KB JS + 82.0 KB CSS gzip** downloaded after Start (the ratchet in #268), 63 JS chunks. On Fast 3G every 100 KB is
about 0.55 s of transfer before parse and compile at 4×.

## The rule that decides each chunk

**Result filing never waits on a download** (the lead's guard on `careerStore.fileResult` / `fileIdeaPay`).
The result screen files the match as it first renders (`app/career/career-payroll.tsx` → `recordSessionResult`), and
the Quarterly Review panel files its own week (`app/today/quarterly-review-panel.tsx`). So:

| Group | Loads | Rule |
|---|---|---|
| **A. Eager** | with the mat, as now | The first frame, and every module on a filing path. |
| **B. Mode-only** | at mat start, only in that mode | Start fetching when the mat mounts; **the Fight button waits until it has loaded** (it is small and arrives during the face-off), so the bout cannot end, and nothing can file, before the module is there. |
| **C. Extras** | after first idle (`requestIdleCallback`, 2 s timeout) | Display only: never files, never on the first frame. A Suspense fallback of `null`; the fetch is long done by the time any of them shows (they show minutes into a bout, or at its end). |

## The chunks (main @ eb4dc2c3, gzip KB)

**A. Eager (stays):** `match-table` 111.9, `card-face` 27.0, `fighter-sprites` 23.1, `match-result` 19.3 and
`career-payroll` 5.0 (filing), `replay-frames` 14.0 (the bundler puts `app/mat/mat-view.ts`, which the HUD reads, in this chunk; see step 4), `auto-battle-ui`
4.8 (the Auto button is on the first frame), and the small shared helpers.

**B. Mode-only, ≈ 41 KB:**

| Mode | Chunks | KB |
|---|---|---:|
| Quarterly Review (files its own week) | `quarterly-review-panel`, `content`, `fighter-picker-chip`, `collection`, `fighter-roster` | 14.1 |
| The Fundamentals exam / Orientation | `fundamentals`, `kata-launch`, `plain-fighter` | 14.2 |
| Daily Bout | `daily-bout-ui`, `daily-challenge-ui`, `use-daily-clock`, `today-day` | 7.0 |
| A guided tour | `use-tour`, `focus-landing` | 6.0 |

**C. Extras after idle, ≈ 45 KB (each checked for first-frame use in its own PR):**

| What | Chunks | KB |
|---|---|---:|
| Banter and voices | `banter-runtime`, `fighter-voices`, `living-dojo` ×2, `living-dojo-load` | 17.0 |
| The bout reel | `bout-reel-dialog` ×2, `replay-reel`, `replay-code` | 14.1 |
| Pack ceremony after a match | `pack-ceremony`, `series-certificates`, `paper-confetti` | 8.4 |
| End-of-bout pieces | `ko-comic`, `match-highlights`, `auto-finished-card`, `level-up-ceremony`, `unlock-reveal` | 9.1 |

Together B + C is ≈ 86 KB, a quarter of the mat's JS. Expected: −0.4 to −0.6 s of mat ready on the phone profile
(≈ −10 to −14%) for a player in a plain Quick Duel; the rest of the −25% has to come from the images (the sprites
lane: 1.33 MB of images compete for the same Fast 3G link) and from step 5.

## Steps (one small PR each, measured with `npm run perf:battle`, same seed, base and head on one machine)

1. **Mode-only modules (B).** A `useModeModule(load, needed)` hook: starts the import when the mat mounts in that mode
   and reports `ready`; the face-off's Fight button is disabled with "Getting the table ready…" until it is. Quarterly
   Review first (it files), then the exam, Daily and the tour. Test: in each mode, filing happens after the module
   has resolved; a plain Quick Duel never requests it.
2. **Extras after idle (C), one group per PR**, starting with banter (largest). `lazyWithRetry` plus `Suspense
   fallback={null}`, prefetched on first idle so it is cached before it can show. Test: the first frame renders without
   it; screenshots of the moment it shows are pixel-identical.
3. **The ratchet records each gain** (`--update-mat`, lower only).
4. **Keep `mat-view.ts` out of the `replay-frames` chunk** (a manual chunk or a split import), so the replay engine (≈ 12 KB) can join C while the HUD keeps `seatStats`.
5. **Then measure `match-table` itself** (112 KB, the biggest single chunk): coverage at first paint on the phone
   profile, to find code that only end-of-bout or desk-mat paths use.

## Risks and guards

- **Filing:** B is held behind Fight, and nothing in C files. Each PR names the filing paths it checked.
- **A slow or failed chunk:** C falls back to nothing (it is extra); B shows the existing load-failed notice from
  `lazyWithRetry` rather than starting a bout without its rules.
- **Pixel drift:** a deferred piece renders identically once loaded. The comparison shot is taken after it shows.
- **Other lanes adding to the mat:** the ratchet (#268) fails any growth, so gains here stay.

## Ownership

Speed lane: the code split (this plan). Sprites lane: image requests and the pose warm-up (`fighter-sprite.tsx`,
card-art URLs, `<img>` attributes). The mobile lane is asked before any edit to `phone-mat.tsx` or `phone-hand-fan.tsx`.
