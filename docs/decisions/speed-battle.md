# Speed lane, battle performance: decisions (December 2026 overnight push)

Same columns as docs/owner-decisions.md; the lead folds these rows into that log.

| # | Topic | Decision | Who | Status |
| --- | --- | --- | --- | --- |
| B1 | Battle probe | `scripts/measure/battle-perf.mjs` (`npm run perf:battle`): seeded Auto bout on a phone profile (390x844 DPR 3, 4x CPU, Fast 3G) and a desktop; frame gaps, long tasks and long animation frames, tap to next frame, cold-load timings and bytes, and heap over 10 matches in one document. Reason: one probe, one seed, so every speed PR's before/after compare like for like. | Claude (speed lane) | Done |
| B2 | Which numbers lead | Phone p95 frame time, dropped frames, tap to next frame, mat time to interactive and route bytes. Desktop frame times are reported but not targeted: the container rasterises in software, so they mostly measure raster. | Claude (speed lane) | Done |
| B3 | Paper lines on the match | The page-wide paper-line drift stops on the match (`.site-frame--match::before`). It animated background-position, which repainted the whole viewport every frame behind a mat that covers it. A compositor-only version needs two oversized layers (about 60 MB at DPR 3), too much for a mid-range phone; other pages keep the drift. | Claude (speed lane) | Done |
| B4 | Card motion reads layout only on a zone change | `useCardMotion` returns early when every zone holds the same cards in the same order (`sameZones`); it measured every card on every match-table render. | Claude (speed lane) | Done |
| B5 | Endless animations stay on the compositor | `tests/ui/endless-animations.test.mjs` fails on a new endless animation of anything but transform/translate/rotate/scale/opacity; today's 17 offenders are listed and may only leave the list. The HP shine moved to translate. | Claude (speed lane) | Done |
| B6 | Play's setup screen without the mat | The one-bout gate loads lazily with the mat, so the setup screen no longer statically pulls the engine session, the rules runtime and the live bout (Play 833 → 528 KB on a phone). The mat's code is fetched once the setup screen is idle, offline and Data Saver excepted; unlike the shell's prefetches it runs on 3G, since starting a match is what Play is for. | Claude (speed lane) | Done |
| B7 | Probe `--think` | The probe can wait on the setup screen before Start (`--think ms`), modelling a player choosing a fighter; 0 (the default) taps at once, as the baseline did. Both are reported. | Claude (speed lane) | Done |
