# Load performance audit: splitting the shell

Owner's ask: "dramatically better performance", on a phone. The Story team found the cause: the front page imported
the card databases and the Second Printing rules runtime into a chunk that **every** page loaded first, so Story Mode's
M2b budgets (docs/story-mode-v2-performance.md) could not be met by Story Mode alone. This page measures that, records
what changed, and sets the budgets that keep it fixed.

## How to re-run it

```sh
npm run perf:audit                                   # build to a temp folder, 3 cold loads per route, print the table
npm run perf:audit -- --no-build --dist dist --runs 1  # reuse a build
npm run perf:audit -- --routes home,cards --new-player # some routes, an empty browser
npm run perf:budget                                  # after npm run build: every chunk, and the shell budgets
node scripts/probes/route-smoke.mjs --dist dist --shots /tmp/shots   # every main route, light and dark, 390 x 844
```

- `scripts/measure/perf-audit.mjs` serves the build the way GitHub Pages does (HTTP/2 over TLS, gzip for text files,
  `Cache-Control: no-cache`), then opens each route **cold** (empty cache, service worker blocked) in Playwright's
  Chromium. `--http1` serves HTTP/1.1 instead (six connections per host: a page of many small files pays extra round
  trips there that it does not pay on Pages).
- **Profile:** 390 x 844 CSS px, DPR 3, touch, iPhone user agent; CPU 4x slower (`Emulation.setCPUThrottlingRate`);
  DevTools "Fast 3G" (562.5 ms RTT, 1.44 Mbit/s down). The same profile as `npm run measure:story`.
- **Player:** a veteran's career (`scripts/probes/perf-veteran-save.mjs`: Clearance Level 30, every mode open), so each route
  shows its real page rather than its lock. That is the owner's situation.
- **Columns:** *JS / CSS to ready* = scripts and stylesheets downloaded before the route was ready, gzip (what Pages
  sends) and raw (what the phone parses). *Ready* = the route's page is on screen with content (no "Unfolding the mat…"
  card). *Interactive* = ready, pushed past every long task until the main thread has been quiet for 1 s. *Blocking* =
  the part of each long task over 50 ms, up to interactive. Medians of 3 runs; the runs agreed within about 2%.
- KB = 1,024 bytes.

## Before (main at 91b619c, 2026-12-12)

| Route | JS to ready (gzip) | JS to ready (raw) | JS files | CSS (gzip) | First paint | Ready | Interactive | Blocking |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Home | 736.4 KB | 3955.4 KB | 22 | 120.9 KB | 6,700 ms | 6,691 ms | **6,691 ms** | 212 ms |
| Story | 912.0 KB | 4659.5 KB | 36 | 132.1 KB | 6,604 ms | 9,061 ms | **9,061 ms** | 196 ms |
| Play (Quick Duel) | 1072.0 KB | 5206.0 KB | 43 | 127.1 KB | 6,636 ms | 9,989 ms | **9,989 ms** | 208 ms |
| Cards | 736.4 KB | 3955.4 KB | 22 | 120.9 KB | 6,648 ms | 6,671 ms | **6,671 ms** | 205 ms |
| Collection | 736.4 KB | 3955.4 KB | 22 | 120.9 KB | 6,840 ms | 6,885 ms | **6,885 ms** | 254 ms |
| Forge | 973.4 KB | 4842.7 KB | 35 | 136.5 KB | 6,580 ms | 9,449 ms | **9,449 ms** | 184 ms |
| Ladder | 1001.2 KB | 4991.6 KB | 46 | 137.6 KB | 6,616 ms | 9,632 ms | **9,632 ms** | 195 ms |
| Settings | 736.4 KB | 3955.4 KB | 22 | 120.9 KB | 6,684 ms | 6,688 ms | **6,688 ms** | 230 ms |

(Over HTTP/1.1 the before numbers are within 1 to 9% of these: the old build loaded few, large files.)

Every route paid the same 736 KB gzip (3.9 MB of JavaScript to parse) before anything rendered: Cards, Collection and
Settings were no faster than Home, because they were all waiting on the same shell. Routes with their own chunk (Story,
Play, Forge, Ladder) paid it and then their own on top.

### Why: what the shell carried

`index.html` modulepreloaded a 3.0 MB `playtest-*.js` chunk (named after the module that happened to share it). Its
biggest modules, and the import that pulled each one in:

| Module | Raw | Pulled in by |
|---|---:|---|
| `content/editions/second-printing/runtime.json` (the rules runtime) | 1,472 KB | Home → `mobile-dojo-home` → `quarterly-review.ts` (to pick this week's boss) |
| `app/data/cards.json` (the card database) | 1,103 KB | 15 shell modules: `career.ts`, `companion-app`, `search.ts`, `quarterly-review.ts`, `daily-launch.ts`, … |
| `app/data/card-effects.json` (structured effects) | 292 KB | Home's Bulletin → `match-edition` → `workshop.ts` |
| `app/cards/card-art.ts` (every card picture's URL) | 259 KB | `companion-app`, `mobile-dojo-home`, `daily-launch` (for fighter portraits) |
| `app/data/rules.json` (the rulebook) | 133 KB | `companion-app` → `canonical-presentation` (Quick Start, Rulings) |
| `content/editions/second-printing/collectible.json` | 94 KB | `search.ts`, `career.ts` |
| React DOM | 523 KB | (needed) |

The largest chunks of the build, before (the shell's marked):

| `forge-sparring.worker-CJ5qo0GW.js` | 3625.1 KB | 586.5 KB |  |
| `away.worker-C7tXxLVd.js` | 3532.9 KB | 575.0 KB |  |
| `saga-odds.worker-D2Th7WuC.js` | 3532.6 KB | 574.4 KB |  |
| `playtest-Bsb8Vuao.js` | 3032.6 KB | 510.4 KB | yes |
| `cards-CjPOzkzo.js` | 1593.5 KB | 156.0 KB |  |
| `playground-C0VocvV2.js` | 1189.8 KB | 305.7 KB |  |
| `playtest--nx55OBp.css` | 454.4 KB | 75.1 KB | yes |
| `playtest-BTYoIxs4.js` | 442.9 KB | 119.6 KB |  |
| `engine-session-DhvYoN-W.js` | 397.9 KB | 104.7 KB |  |
| `effects-Bvf0An3x.js` | 319.8 KB | 23.0 KB |  |
| `main-CM9dKIWd.js` | 314.7 KB | 92.0 KB | yes |
| `saga-home-CLbbFAw2.js` | 268.0 KB | 69.9 KB |  |
| `structured-effects-BYMOn19U.js` | 254.2 KB | 28.8 KB | yes |
| `fighter-voices-KU00I4wi.js` | 203.9 KB | 50.8 KB | yes |
| `core-ofLbV5_W.js` | 197.7 KB | 51.7 KB |  |
| `quick-duel-table-55VBE9u6.css` | 175.5 KB | 32.2 KB |  |
| `quick-duel-table-27YcEHQf.js` | 173.2 KB | 52.4 KB |  |
| `fighter-sprites-BsMb6cUc.js` | 152.1 KB | 24.2 KB |  |
| `story-mode-C0YEximl.js` | 123.3 KB | 36.7 KB |  |
| `main-CyUyP3XM.css` | 122.3 KB | 22.3 KB | yes |
| `card-forge-page-D6B1DpxL.js` | 115.6 KB | 36.0 KB |  |
| `card-inspector-CRs2Fmvv.js` | 106.0 KB | 15.4 KB |  |
| `clash-engine-B9Li3YDc.js` | 103.1 KB | 17.0 KB |  |
| `story-mode-page-Bf3Ck4-t.js` | 93.0 KB | 25.8 KB |  |

The whole build was 225 JS/CSS files, 23.6 MB raw / 4.4 MB gzip (three simulation workers alone are 3.5 MB each; they
load only when a simulation runs).

## After (branch perf-split at ee97d8f, 2026-12-12)

Same profile, HTTP/2, medians of 3 runs (the runs agreed within 3%), no page errors in any run.

| Route | JS to ready (gzip) | JS to ready (raw) | JS files | CSS (gzip) | First paint | Ready | Interactive | Blocking |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Home | 238.9 KB | 830.3 KB | 15 | 89.0 KB | 3,512 ms | 3,500 ms | **3,500 ms** | 109 ms |
| Story | 500.5 KB | 2263.1 KB | 27 | 97.0 KB | 4,948 ms | 5,232 ms | **5,232 ms** | 40 ms |
| Play (Quick Duel) | 974.8 KB | 4888.6 KB | 54 | 99.0 KB | 7,784 ms | 8,044 ms | **8,044 ms** | 44 ms |
| Cards | 561.6 KB | 2571.3 KB | 49 | 116.2 KB | 5,516 ms | 5,775 ms | **5,775 ms** | 86 ms |
| Collection | 562.3 KB | 2572.4 KB | 51 | 116.2 KB | 5,532 ms | 6,014 ms | **6,014 ms** | 107 ms |
| Forge | 901.5 KB | 4648.1 KB | 45 | 112.1 KB | 7,424 ms | 7,763 ms | **7,763 ms** | 114 ms |
| Ladder | 893.7 KB | 4639.0 KB | 56 | 103.8 KB | 7,356 ms | 7,664 ms | **7,664 ms** | 44 ms |
| Settings | 382.5 KB | 1371.9 KB | 38 | 107.5 KB | 4,420 ms | 4,714 ms | **4,714 ms** | 64 ms |

| Route | JS to ready, gzip | Time to interactive | Change |
|---|---:|---:|---:|
| Home | 736 KB → **239 KB** | 6.7 s → **3.5 s** | -48% |
| Story | 912 KB → **501 KB** | 9.1 s → **5.2 s** | -42% |
| Play (Quick Duel) | 1,072 KB → **975 KB** | 10.0 s → **8.0 s** | -19% |
| Cards | 736 KB → **562 KB** | 6.7 s → **5.8 s** | -13% |
| Collection | 736 KB → **562 KB** | 6.9 s → **6.0 s** | -13% |
| Forge | 973 KB → **902 KB** | 9.4 s → **7.8 s** | -18% |
| Ladder | 1,001 KB → **894 KB** | 9.6 s → **7.7 s** | -20% |
| Settings | 736 KB → **382 KB** | 6.7 s → **4.7 s** | -30% |

Home also parses 830 KB of JavaScript instead of 3.9 MB, and its first paint comes at 3.5 s instead of 6.7 s. After
merging main (Story Mode v2 M3) the shell is 242 KB gzip.

### What changed

All structural: imports, loaders and the build. No engine module, rules data, card content or match contract changed;
`app/play/play-setup.tsx` is untouched.

1. **A card index for the shell** (`app/data/card-index.json`, 215 KB raw / 25 KB gzip, generated by
   `npm run cards:index` and by `game:generate` / `editions:build`). Each card's id, name, type, subtype, deck and zone;
   fighters with their flavor and stats; the Second Printing's dealt and collectible ids. The career economy, the
   Quarterly Review, the Daily Bout, the Bulletin, Job Board dispatch, the collection sources, career summaries and
   Home's fighters read it (`app/cards/card-index.ts`) instead of the full databases. `tests/collection/card-index.test.mjs` fails if it
   drifts from the databases, so the shell can never show different names or counts from the pages.
2. **Lazy pages.** The Card Library and Collection (with the map of every card picture, `app/card-image-urls.ts`), Full
   Rules, Glossary, Quick Start, Rulings and Backstory (moved unchanged from `companion-app.tsx` to
   `app/learn/reference-pages.tsx`), Search, Settings, and Home's two below-the-fold card panels (Card of the Day, Forge Five)
   each load with their page. Each shows the house loading card ("Pulling the file…"), or the Card of the Day's own
   paper skeleton.
3. **Search loads its index on first keystroke.** `app/shell/search-text.ts` holds the light half (normalising, result
   groups); `app/shell/search.ts` keeps every export.
4. **Launch buttons build their table at the tap.** Daily Bout, the Bulletin's Incident and Orientation Day call
   `withMatchTable` (`app/result/match-tables.ts`): the match-table builder, which needs the Workshop and with it the card
   database and the structured effects, is prefetched once Home is idle, so the tap does not wait. Orientation Day's
   set-up and spotlight tour load the same way.
5. **Fighter portraits split from the card art map** (`app/mat/fighter-art.ts`, re-exported by `app/cards/card-art.ts`).
6. **Each route preloads its own files** (`scripts/lib/route-preload.mjs`). Without it, a cold visit to `#cards` waited for
   the shell to download and run before it even asked for the Card Library: a waterfall that made Cards and Collection
   slower than before (8.1 s) although they downloaded less. A small inline script in `index.html` now reads the hash
   and modulepreloads that page's files alongside the shell (stylesheets are only preloaded, so the cascade order is
   unchanged; the script is hashed into the Content-Security-Policy).
7. **Settings and search stopped loading the card database**: `app/result/match-printing.ts` (the printing helpers, split from
   `match-edition.ts`, which re-exports them) and `rules.json` read directly where only the rulebook was needed.

The service worker still keeps every file offline play needs: its list is built from the entry's static and lazy
imports, so it now holds 274 of the build's 279 scripts and stylesheets (before: 220 of 225). The five it leaves out are
the same kinds as before: the three simulation workers and the internal playground.

### Checked

- `npm test`: 2,032 pass, 0 fail, 2 skipped (live Postgres), after merging main.
- `npm run build`, including the new budget check.
- `node scripts/probes/route-smoke.mjs`: Home, Story, Play, Cards, Collection, Forge, Ladder, Settings, Full Rules, Quick
  Start and Rulings at 390 x 844 in light and in dark: each renders its page with its data and logs no error (22/22).
- The same 19 routes in the old and the new build with the same save and a seeded `Math.random` show the same text,
  except Settings' randomly rolled default agent name.

## On main (merged 2026-12-12, decision 297)

perf-split was merged after the new app shell (decision 271), the Field Agent ID card (272), the phone pages (273, 274),
the one-collection cut-over (275 to 280), the Field Manual (281), the deck shuffle (282), the Second Printing cut-over
with the character cards (283, 284) the Fine Print series, mode reveal, avatars and Forge on the Second Printing (285 to
291) the phone hand, Wardrobe and storage clean-up (292 to 294) the hand layout setting (295) and Field Data on the
Second Printing (296), which brought their own code into Home's first paint (309 KB gzip with the shell pieces static,
272 KB with the Field Manual's term slip, 342 KB with the Forge's effect programs). These now load on demand, so the
budget holds with room to spare:

- **The Desk** (the one menu): its own chunk, fetched once the page is idle; its search index loads on the first
  keystroke (the old search palette did the same).
- **The Field Agent ID card and the Badge Office** (its back), and **the series celebration**: their own chunks,
  fetched right after first paint.
- **Home's phone folder** (the Dojo Record line, then Bulletin · Card of the day · Forge Five) and **the stacked Home's
  Bulletin** (it carries the Kata Problem sets and the rivalries): their own chunks, like the card panels beside them.
- **The Field Manual** (it replaced the Glossary and Rulings): its own page chunk; the old #glossary, #rulings and
  #house-rules addresses preload it. The level meter's Merit slip (app/ui/term-lazy.tsx) reads as a plain word until the
  slip's file (the Field Manual and the rulebook) arrives.
- **The Forge's rules and effect programs** (the Forge on the Second Printing, decision 289, made them import the
  effect-program engine): Personnel records read forged card IDs from app/forge/forge-table-ids.ts, and loading a save reads
  the binder through a dynamic import. The mode reveal takes fighter portraits from app/mat/fighter-art.ts, not the map of
  every card picture.

Home's first-paint JS on main: **232.3 KB gzip**, 17 files (perf-split alone: 238.9 KB); CSS 86.8 KB gzip. The service
worker still precaches every lazy chunk, and now matches kept files with `ignoreVary` (vite preview answers
`Vary: Origin`, which made every kept module script miss offline). Not precached, as before: the three engine workers
(Story odds, offline sparring, Forge sparring, about 590 KB gzip each) and card and fighter art, which is kept as it is
first shown; offline, the Story odds and art not yet seen are missing, and the pages work without them.

## Budgets (CI)

`npm run build` ends with `scripts/check/check-bundle-budget.mjs`, so `npm run verify` and the Pages deploy fail on a
regression. It reads the built `index.html`: the entry, its modulepreloads and everything they import statically are
the shell, which is Home's first paint.

| Budget | Limit | Now |
|---|---:|---:|
| Home's first-paint JS (gzip) | 250 KB | 242 KB |
| Home's first-paint CSS (gzip) | 130 KB | 89 KB |
| Any one shell file (raw) | 700 KB | 615 KB |
| Card database, Second Printing runtime, structured effects or rulebook in the shell | none | none |

**Why 250 KB.** On the audit's phone (Fast 3G, 1.44 Mbit/s, about 175 KB/s), 250 KB gzip is about 1.4 s of transfer;
with the HTML, the CSS and two or three round trips at 562 ms, Home is interactive in about 3.5 s, half the 6.7 s it
took before. At 4x CPU the roughly 850 KB of JavaScript it expands to costs about 110 ms of blocking time in total.
Every 50 KB gzip more on Home adds about 0.3 s on this phone, so the budget sits just above today's shell: it leaves
about 8 KB of room, and a feature that needs more on Home should load its part lazily, as the Card of the Day does. The database rule is by
content, not size: each database is recognised by a key every one of its records carries (`sourceRulesVersion`,
`triggerLabel`, `resolver`, `meaning`), so a slim index passes and the full data fails wherever it lands.

`tests/shell/bundle-budget.test.mjs` covers the checker; `tests/shell/route-preload.test.mjs` checks that every preloaded module is
one the shell loads lazily and that every page's own address has a preload.

## For Story Mode (M2b)

The Story board no longer pays for the card database and the runtime through the shell: Story now loads 501 KB gzip to
an interactive board in 5.2 s (from 912 KB and 9.1 s). What remains is Story Mode's own chunks (`saga-home` and what it
imports); `npm run measure:story` and `npm run audit:story` can now be held to their M2b budgets without app-wide work.

## Left for later

- **Play, Forge and Ladder** still load about 900 KB gzip: the mat (`playtest.tsx`, `engine-session`, the card
  database, the runtime and the effects) is genuinely needed there. Splitting the mat itself (for example the Second
  Printing runtime only for Second Printing tables) is engine-adjacent work for the one-engine plan.
- **`app/mat/mat.css`** (455 KB raw, 75 KB gzip) is imported globally by `src/main.tsx` and so is in the shell's CSS.
  Moving it to the mat changes the cascade order, which needs a light-and-dark visual pass of every page.
- **Full Rules** still reads `canonical-presentation.ts`, which loads `cards.json` for its starter examples.
- The Card Library loads both printings' full data: a per-printing split would cut Cards and Collection further.
