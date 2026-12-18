# Speed lane, battle performance: decisions (December 2026 overnight push)

Same columns as docs/owner-decisions.md; the lead folds these rows into that log.

| # | Topic | Decision | Who | Status |
| --- | --- | --- | --- | --- |
| B1 | Battle probe | `scripts/measure/battle-perf.mjs` (`npm run perf:battle`): seeded Auto bout on a phone profile (390x844 DPR 3, 4x CPU, Fast 3G) and a desktop; frame gaps, long tasks and long animation frames, tap to next frame, cold-load timings and bytes, and heap over 10 matches in one document. Reason: one probe, one seed, so every speed PR's before/after compare like for like. | Claude (speed lane) | Done |
| B2 | Which numbers lead | Phone p95 frame time, dropped frames, tap to next frame, mat time to interactive and route bytes. Desktop frame times are reported but not targeted: the container rasterises in software, so they mostly measure raster. | Claude (speed lane) | Done |
