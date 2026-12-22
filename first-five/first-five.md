# First five minutes: Orientation Day to the first win (lane L15)

Measured 2026-12-22 with a Playwright probe (`/tmp/claude-0/s/323206770752/scratchpad/f5/first-five.mjs`): a brand-new
save, 390x844, `hasTouch` + `isMobile`, light and dark, motion on (`no-preference`) and reduced. The probe taps only
visible controls, by role and name or the control the ring stands around, with a seeded 300–600 ms think pause per
decision. Builds: origin/main 633ff9c5 (port 4321) and improve/first-five-minutes (port 4322), both `vite preview`.

**The real path** (read from `app/home/home-lead.ts`, `app/learn/orientation-launch.ts`, `content/tours/first-match-second-printing.json`):
Home's lead is Orientation Day ("Fight the Dummy", y=360, 327x44) → a face-off ("FIGHT!") → the first-match spotlight
tour on a seeded match against the 8 HP Crash Test Dummy. That match is the Dummy bout and the first won, hand-played
bout. The Fundamentals' Exam 1 comes after it, not before; no screen precedes Home on a new save (no dialog on first paint).

## Totals (probe time; a person also reads)

| Build | Theme | Motion | Minutes | Taps | Next taps | First card played |
|---|---|---|---|---|---|---|
| main | light | reduced | 0.47 (28.4 s) | 21 | 3 | 7.8 s, tap 6 |
| main | light | on | 0.80 (47.8 s) | 21 | 3 | 9.3 s, tap 6 |
| main | dark | reduced | 0.48 (28.6 s) | 21 | 3 | 8.1 s, tap 6 |
| main | dark | on | 0.79 (47.5 s) | 21 | 3 | 9.3 s, tap 6 |
| branch | light | reduced | 0.42 (25.5 s) | 18 | 0 | 6.8 s, tap 5 |
| branch | light | on | 0.75 (45.3 s) | 18 | 0 | 8.5 s, tap 5 |
| branch | dark | reduced | 0.44 (26.4 s) | 18 | 0 | 7.3 s, tap 5 |
| branch | dark | on | 0.74 (44.6 s) | 18 | 0 | 7.9 s, tap 5 |

Reading time is not in those numbers. The guide's visible words: 391 on main, 367 on the branch; at 230 words a minute
that is about 102 s and 96 s. **Estimated time for a person: about 2.2 min (reduced) to 2.5 min (motion on) on main;
about 2.0 to 2.3 min on the branch.** The study's "a couple of minutes" holds on both; the win is reached one-thumbed in
both themes, with every tapped control at least 44px and none in the top third at 390.

## Stages, main, light, motion on (motion reduced in brackets)

| Stage | At (s) | Stage time (s) | Taps | Guide note at 390 |
|---|---|---|---|---|
| Home first paint | 0.4 (0.4) | 0.4 | 0 | — |
| Face-off | 2.5 (2.0) | 2.1 (1.6) | 1 | — |
| 1 Welcome (explain) | 4.3 (3.6) | 1.8 (1.5) | 1 (FIGHT!) | 219px at y528: covers the hand, dock CTA dimmed |
| 2 Initiate | 5.6 (4.5) | 1.3 (1.0) | 1 (Next) | 199px at y569, covers the hand |
| 3 Your hand | 6.9 (5.8) | 1.3 | 1 | 179px at y368, covers hand and own HUD |
| 4 Throw it | 8.5 (7.2) | 1.6 (1.3) | 1 | 135px strip at top |
| 5 How damage works (explain) | 16.3 (9.1) | **7.7** (2.0) | 1 | 219px, covers hand and own HUD |
| 6 Wild Swing | 17.4 (10.1) | 1.1 (1.0) | 1 (Next) | 179px, covers hand and own HUD |
| 7 Practice | 30.3 (14.9) | **12.9** (4.8) | 5 (4) | 199px, covers hand and own HUD |
| 8 Done fighting | 31.6 (17.2) | 1.3 (2.3) | 1 (2) | 179px, covers the hand |
| 9 The Market | 33.3 (18.5) | 1.7 (1.2) | 1 | 199px, covers the hand |
| 10 Belts (explain) | 34.8 (19.8) | 1.5 (1.3) | 1 | 278px, the tallest note |
| 11 Finish your turn | 35.8 (21.0) | 1.0 (1.3) | 1 (Next) | 199px, covers the hand |
| 12 Incoming! | 38.0 (22.4) | 2.2 (1.4) | 1 | 154px at top |
| 13 Strike back | 41.9 (25.0) | 3.9 (2.6) | 2 | 199px, covers own HUD |
| Win (result sheet) | 47.1 (27.9) | 5.2 (2.8) | 2 | — |

Dark matches light within 0.3 s at every stage. Branch tables per theme and motion: `measurement.md` on
shots/l15-missing, folder first-five/.

## Friction, ranked by time cost

| # | Friction | Cost | Kind |
|---|---|---|---|
| 1 | The hit animation holds the mat between steps with motion on: 7.7 s after the first throw, 12.9 s around Wild Swing (4.8 s reduced, of which 4 taps are the Wild Swing bonus and zone sheets) | ~17 s motion on | Needs a mat-wide motion decision (impact length), not Orientation-only |
| 2 | Reading: 391 words in 13 notes (≈102 s at 230 wpm); the Belts note alone is 51 words and 278px | ~100 s | Tour-content decision to cut words; presentation made it lighter to scan (F5-D1) |
| 3 | Three explain steps (Welcome, How damage works, Belts) each stop play for a Next; on Welcome the next control (Start attacking) is dimmed under the scrim | 3 taps, ~3 s plus a dead beat each | PRESENTATION-ONLY: fixed (folded) |
| 4 | The guide's note covers the hand on 9 of 13 steps and the player's own HP row on 6; median 199px, max 278px | constant | PRESENTATION-ONLY: fixed (coach strip: hand 4 of 10, own HUD 0 of 10, median 153px, max 173px) |
| 5 | Wild Swing asks two sheet choices (bonus, then zone) in the tutorial's first turn | 2 taps, ~2 s | Tour-content decision (Second Printing's card) |
| 6 | The face-off is one more tap before the match | 1 tap, ~1.6 s | Mat/ceremony decision |
| 7 | Market opens as a full-screen sheet in the first turn | ~1.5 s | Tour-content and mat decision |
| 8 | "Speed 3 vs 1" initiative tag reads at low contrast under the scrim in dark | — | Presentation, not a lit control; left (noted in the decisions doc) |

Not found: no modal on first paint, no "Got it", no scroll needed for any tap, no dead end, no target under 44px, no tap
in the top third at 390, no console errors (both builds, both themes, both motion settings). Note on the lead's count:
main has 13 *steps* but 3 Next taps; the other 10 steps were already advanced by tapping the lit control.

## Screenshots

Stage shots per build and theme: first-five/probe-before and first-five/probe-after on shots/l15-missing. Harness shots
(six sizes, both themes, full page) of step 1 and step 2 before/after with diffs: first-five/step1-*, step2-*.
