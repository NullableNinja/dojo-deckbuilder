# Story odds: measured once, kept on the device, Quick-file never waits (December 2026)

Owner path, from the bug hunt: the Story odds took 3–10 s ("Measuring the odds…" on a bout card, "boss odds: measuring…"
on every level-up pick), and Quick-file waited on them. A measure plays the bout from a fixed seed set
(engine/story/odds.mjs), so the same setup always gives the same odds, and caching it is safe.

| # | Rule | Where |
|---|---|---|
| SOC-1 | Within a page load a setup is measured once. A second ask while it is being measured waits on that measure; later asks have the answer at once. | `app/story/odds-cache.ts`; `tests/story/story-odds-cache.test.mjs` |
| SOC-2 | The setups a screen still needs go to the one bout worker in one batch. A level-up's "as it stands" and its picks are one request, and a setup repeated among them is measured once. | `app/story/story-odds.ts`, `app/mat/bout.worker.ts` ("story-odds" takes `setups`) |
| SOC-3 | Measures are kept on the device (`paper-fu-story-odds-v1`, internal: never exported or synced; the latest 200). After a reload the last measure for the same setup shows at once with "≈". One fresh measure then runs behind everything else and replaces it, since the engine may have changed between page loads. | `app/story/odds-cache.ts`; `app/platform/save-manifest.ts` |
| SOC-4 | Quick-file never waits for odds it already has: a stored ("≈") measure opens it under the same threshold (`rules.quickFile.minOdds`). Quick-file's own bout goes ahead of every waiting measure in the worker's queue. | `quickFileBlock`, `queuePlace` in `app/story/odds-cache.ts` |

SOC-4 means a Quick-file on a "≈" measure is judged by the measure from the player's last page load. Only a change to the
engine between two loads can make it differ from the fresh one, and the fresh one replaces it as soon as it lands.
