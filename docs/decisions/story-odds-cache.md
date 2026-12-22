# Story odds: measured once, kept on the device under a version (December 2026)

Owner path, from the bug hunt: the Story odds took 3–10 s ("Measuring the odds…" on a bout card, "boss odds: measuring…"
on every level-up pick), and Quick-file waited on them. A measure plays the bout from a fixed seed set
(engine/story/odds.mjs), so the same setup always gives the same odds, and caching it is safe.

| # | Rule | Where |
|---|---|---|
| SOC-1 | Within a page load a setup is measured once. A second ask while it is being measured waits on that measure; later asks have the answer at once. | `app/story/odds-cache.ts`; `tests/story/story-odds-cache.test.mjs` |
| SOC-2 | The setups a screen still needs go to the one bout worker in one batch. A level-up's "as it stands" and its picks are one request, and a setup repeated among them is measured once. A setup that throws fails alone: the worker returns `{ error }` in its place, and the level-up shows "boss odds unavailable" for that pick only. | `app/story/story-odds.ts`, `app/mat/bout.worker.ts` ("story-odds" takes `setups`) |
| SOC-3 | Measures are kept on the device (`paper-fu-story-odds-v1`, internal: never exported or synced; the latest 200) under a **version**: the rules revision, the build (the commit it was made from, `VITE_APP_BUILD` in vite.config.ts, which covers the engine, bots, content and auto-styles) and the seed set. On load, a record of another version is dropped whole, and malformed entries are skipped. A write reads the record again and merges into it, so two tabs do not erase each other's measures. | `app/story/odds-cache.ts`; `app/story/story-odds.ts` `ODDS_VERSION`; `app/platform/save-manifest.ts` |
| SOC-4 | A stored measure of the same version is the measure a fresh one would give, so it serves at once with no new measure, and opens Quick-file under the same threshold (`rules.quickFile.minOdds`). After a deploy, Quick-file waits for a fresh measure. Quick-file's own bout does not wait behind queued measures: it goes ahead of them in the worker's queue. | `quickFileBlock`, `queuePlace` in `app/story/odds-cache.ts` |
| SOC-6 | **The worker pool.** A bout's 8 seeds are played side by side in min(2, cores − 1) workers on a device that reports at least 4 GB of memory (`navigator.deviceMemory`). Everywhere else there is one worker, including browsers that don't report memory (Safari on every iPhone), since cores say nothing about memory. The results are tallied in seed order by the engine's own `boutOdds`, so the odds are byte-identical to one worker's. Workers start on first need. With nothing to do, the second stops after 5 s and the first after 30 s. Quick-file still goes first. | `app/story/odds-pool.ts`; `tests/story/story-odds-pool.test.mjs` |
| SOC-5 | A Boss fight's profile, stage, encounter and corner are part of the odds key, alongside the fighters, difficulty, HP and seats. | `oddsKey` in `engine/story/odds.mjs` |

**Memory.** The worker's file is 3.7 MB, but a worker that has measured a bout holds about 95 MB resident, measured in Chromium: the renderer grows by 97 MB with one worker and by about 185 MB with two. That is why a second worker needs 4 GB of reported device memory and is the first to go when idle (5 s), and why the first worker stops after 30 s idle.

**Timing.** The first open of a bout card was 4.5 s on main and 4.9 s with this change, at 4× CPU. That gap is noise, not
a batch wait: a bout card asks for one setup, so its batch holds one bout, and the worker's work is the same. Repeated
runs of the same build vary by about ±0.5 s. A first open still costs its full measure. With the engine's host composed once per game (#458) and
the pool, the odds land about 1.3–1.6 s after the bout card is up, against 2.0–2.2 s with one worker. The card's first
open has a median of 3.5 s at 4× CPU (3.9 s with one worker), and a level-up's 5.0 s (7.5 s). The rest is page load,
1.7–2.8 s before the card exists.
