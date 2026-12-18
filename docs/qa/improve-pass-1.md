# Improvement process, pass 1 (December 18, 2026)

Lane L15 runs the owner's recurring improvement process. Each pass is a chain of four subagents: one scanner finds problems, one designer designs the best fix for each, one implementer builds them, and one reviewer checks they work and solve what the scanner found.

Lens (the owner's words): mobile first, "a TRUE mobile game, not just pretending to be one". Desktop and tablet stay acceptable. Marketability and profitability are in scope.

## Scanner

The scanner played a production build of main at 390x844 and 360x800 with touch. It played as a brand-new player (Orientation, then a free Quick Duel, reloads, Home) and on a Level 14 save (Today, Daily Bout, Play, Ladder, Collection, Fundamentals, Fight a Friend, Settings). It skipped everything already listed in the missing-functionality, bug-hunt, accessibility and enhancements docs.

| ID | Finding | Size | Went to |
|---|---|---|---|
| P1-01 | Back from a card inspected mid-match leaves the match, and at the end of Orientation it skips the first result | S | **#173** |
| P1-02 | The mat stays live about 1.7 s after the K.O.; a centre tap opens the card over the K.O. | S | **#173** |
| P1-03 | A new player's Home bulletin advertises three activities that all dead-end at the Level 4 gate | S | **#174** |
| P1-04 | The Daily Bout's play button sits 1.3 to 1.5 screens down | S | Daily Bout lane |
| P1-05 | The Merit a match pays and the Merit Home shows disagree | S | Economy lane (L3) |
| P1-06 | The first free Quick Duel opens with 2 to 4 blocking screens and systems Orientation never taught | M | This lane, pass 2: the "basic table" (lead, Dec 18) |
| P1-07 | A mid-match scene change is labelled "Opening scene", and "Leaving <old>" never shows | S | **#175** |
| P1-08 | The result screen does not survive a reload or a discarded tab | M → S | **#176** |
| P1-09 | The Auto sheet's "Start Auto" is cut off at the bottom of a phone | S | Mobile lane (W1-10, dock work) |

The scanner also noticed issues for other lanes; the lead routed them:

- **Accessibility:** two items, both closed by the accessibility lane as not reproducible (A11Y-D7 and A11Y-D8).
- **Visual copy:** two items.
- **Economy wording:** two items.
- **Card text:** one item.

## Design, build, review

| PR | Fix | Review verdict | Tests written first |
|---|---|---|---|
| #173 | `cardEntry`: the card Dossier holds one history entry over the match's exact address. The mat is `inert` from the K.O. to the result. | PASS WITH NITS. The should-fix (close then reopen within about 50 ms) was fixed before the PR. | `card-route-history` (9 cases), `ko-hold` |
| #174 | `bulletinActivities` is gated like `activitySchedule`. Gated bulletin rows render nothing. | PASS WITH NITS | `bulletin-activities` |
| #175 | `sceneChangeOf`: "opening" means there was no previous scene, and the outgoing name comes from `sessionCard` | PASS | `scene-change` |
| #176 | The result on screen is kept for the browser session and reopened once at startup through the existing result-only launch, so it pays once | PASS WITH NITS | `shown-result` (5 cases) |

For every PR:
- `npm test` passed after merging main at 7d46a18d.
- `npm run health` passed, and no number rose.
- `npm run build` passed. Shell is 225.5 to 226.1 of 250 KB gzip.
- Screenshots were taken in light and dark, and are linked in each PR.

The decision rows are in `docs/decisions/improve-p1.md`, IP1-A1 to IP1-D2.

## What the process learned

- **The reviewer earns its keep.** It caught a close-then-reopen race in #173 that the implementer's probes could not see. It also found that the implementer's K.O. probe tapped the page frame instead of the centre card, so it never proved the fix.
- **Browser probes need settled, accessible measurements.** The accessibility lane closed two scanner items as artefacts: a button name read from `innerText` alone, and a position measured mid-animation. From pass 2 on, scanners name controls by their computed accessible name (Playwright `getByRole`) and measure only after animations settle, or with reduced motion.
- **The history model is now one rule.** The Desk, the ID card and the card Dossier each hold one entry: Back closes it, and closing in place steps back. One gap remains (below).

## Follow-ups for pass 2

- The mat's other sheets (fight log, Loadout, Combos, Desk on the mat) hold no history entry, so Back from them still leaves the match.
- After a mid-match reload, the current scene is re-revealed as "Opening scene · Round N".
- The "Leaving <scene>" line uses a hardcoded `rgba(255,250,240,.75)` (`mat.css:3807`), not a token.
- The `#home/weekly-incident` direct link still offers a Level 1 player "Answer the incident".
- A force-quit installed app loses the shown result. The proposal is a "Last result" row on setup (IP1-D2).
- From the lead: P1-06's basic table, W1-09 (the result folder tab covers the result sentence) and W1-23 (state colours drawn by tokens, the same in both themes).
