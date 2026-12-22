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
| SOC-5 | A Boss fight's profile, stage, encounter and corner are part of the odds key, alongside the fighters, difficulty, HP and seats. | `oddsKey` in `engine/story/odds.mjs` |

**Timing.** The first open of a bout card was 4.5 s on main and 4.9 s with this change, at 4× CPU. That gap is noise, not
a batch wait: a bout card asks for one setup, so its batch holds one bout, and the worker's work is the same. Repeated
runs of the same build vary by about ±0.5 s. A first open still costs its full measure. The worker speed-up (the engine's
host composed once per game, and a small worker pool) is separate work.
