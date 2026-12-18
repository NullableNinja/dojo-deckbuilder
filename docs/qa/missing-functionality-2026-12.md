# Missing functionality inventory (December 2026 push, Phase 3)

The owner asked: "find anything half built, stubbed, TODO'd, or shown in the UI but not working, and finish or remove it."

This file has one row per item: the file, what is missing, the finish or remove decision, and the owning lane. This lane finishes or removes items in unowned areas. Items inside areas other lanes are rebuilding are listed here and handed to those lanes; this lane does not touch them.

Enhancement and consolidation ideas are in `docs/design/enhancements-and-consolidation.md`.

## How it was found (main @ 28d6176, December 18)

1. **Code markers.** I grepped app/, engine/, src/ and content/ for TODO, FIXME, XXX, HACK, "coming soon", "not yet", "not offered", "placeholder", hard-coded `disabled`, `enabled: false` and `comingSoon`. There is **no TODO, FIXME or XXX in app/ or engine/**. The only marker is a placeholder check in `scripts/story/story-campaigns.mjs`.
2. **Unreferenced files.** A reachability walk starts from the HTML entry pages and follows imports, dynamic imports, workers and CSS @import. It is now a test: `tests/shell/app-module-reach.test.mjs`. I also checked the unused exports in every `.tsx` file, and every `content/*.json` file that nothing in app/ or engine/ reads.
3. **Phone click-through.** I used a production build (`vite preview`) at 390×844 with touch and reduced motion, as a fresh profile and as a veteran profile (`scripts/lib/phone-budget-veteran.mjs`). The pass visited 24 routes and every visible tab on each. On each screen it listed every visible button, link, tab and summary that is not disabled and has no React handler, no `href` and no form. It also collected page errors and every `#hash` link. **Result: no control without a handler, no page error, and every hash link resolves.** The disabled controls it found are all deliberate:
   - locked Story chapters;
   - sealed Fundamentals exams;
   - locked Wardrobe items;
   - the pager's ends;
   - "Download mode" with no service worker;
   - "Open" and "Watch" before a code is typed.
4. **Settings.** Every stored setting has a reader. `density: "tight"` changes very little (`app/ui/globals.css:877-880`). That is noted for the mobile lane.

## Inventory

The **Decision** column says what happens to each item:

- **Removed here** or **Fixed here**: done in this lane's PR.
- **Finish (lane)**: handed to the lane rebuilding that area.
- **Keep dormant**: built on purpose and waiting on something named in the row.
- **Proposal**: needs the owner.

| ID | File | What's missing | Decision | Owning lane |
|---|---|---|---|---|
| MF-01 | `app/home/office-pool-notice.tsx`, `.css` | The Office Pool's old Bulletin notice. The Office Pool moved to Today's schedule (`app/today/today-schedule.tsx`), and nothing has rendered this notice since commit 9ee2dd9 (Dec 14). | **Removed here.** The test now fails on any new orphan file. | This lane |
| MF-02 | `app/learn/tour/guided-tours.tsx` `TourOffer`; `content/tours/forge-first-card.json` `offer`; `content/tours/tour.schema.json` | The Forge's one-time "First time in the Forge?" sheet: the component, its copy and its schema. The owner took the sheet out of the Forge on Dec 14 (9ee2dd9, mobile usability), and "Show me how" on the Forge's home still starts the tour. | **Removed here.** The tour loader now refuses an `offer` block (`tests/learn/tour-script.test.mjs`). | This lane |
| MF-03 | `app/platform/cloud-community.ts`, `cloud-runtime.ts` `communityCloud()`, `cloud-ghost-report.tsx` | The community client from lane 39 is built and tested: real players' Ladder ghosts, pack-pull counts, rivalry standings, and a Report button. `communityCloud()` is **never called**, so no player sees any of it, even though Migration 3 is live. | **Keep dormant. Proposal:** wire it in after the Phase 4 security review, because it does network writes (`file_ladder_ghost`, `file_pack_pulls`, `file_rivalry_kos`). Owner question in the lane PR. | Security (Phase 4), then its own lane |
| MF-04 | `content/packs.json` `quota`, `pay-grades`, `office-pool`, `rivalry` (`enabled: false`) | These features are built but pay nothing. PR #62 turns on quota, pay-grades and office-pool. | **Finish (lane).** | Economy / owner decisions batch (#62) |
| MF-05 | `content/packs.json` `lost-and-found` (`enabled: false`); `app/collection/lost-and-found-pack.ts:9` | Lost and Found is built but switched off. Its paid claim (1 Ticket Stub) is not offered. The owner decided: turn it on, with the daily pick waiting for one filed match. | **Finish (lane).** | Economy |
| MF-06 | `content/packs.json:1897-1920` (`comingSoon: true`); `app/career/career-labels.ts:19`; `app/collection/collection-unlocks.tsx:54`; `app/career/level-meter.tsx:20` | Level 30 promises four Examiner fighters (DDB-CHR-CORE-042 to 045) that show as "coming soon" silhouettes. Reaching L30 grants nothing for them. | **Proposal.** They need four fighter cards (canon and art). Listed for ChatGPT below. | Owner / ChatGPT (canon, art) |
| MF-07 | `app/ui/progress-tracker.ts` | This is a shared progress-record shape, and only its test uses it. Its header plans adoption by Kata, Fundamentals and Job Board progress. | **Keep dormant.** The `martin-clean-code` lane adopts it, and it is listed as the reader for enhancement P1. | Clean code |
| MF-08 | `app/story/classic-story-data.ts` | Retired Classic Story data that only Story tests read. | **Finish (lane).** Delete it when Story is rebuilt. | Story |
| MF-09 | `engine/bosses/boss-v2-fairness.mjs`; `content/bosses/roster.json:3` `yourLadderV2: false` | The Boss V2 fairness checks run only in tests. Boss rules V2 are built but off, and the owner decided against shipping V2 as is. | **Finish (lane).** | Bosses V3 |
| MF-10 | `content/daily-climb.json` | Copy for an unbuilt "Daily Climb" mode (a shared daily Ladder route). Only `content:check` reads it. | **Proposal** N4 in the enhancements doc. Decide after the Daily Bout redesign. Kept for now. | Daily Bout / Ladder (owner) |
| MF-11 | `content/ladder-dice.json` | Copy for the Ladder corridor dice. Nothing in app/ reads it yet. | **Finish (lane).** | Ladder dice |
| MF-12 | `content/item-plain-words.json` | Plain-word lines for Story's Desk Items, Liabilities and curses (the Ladder's six boons already have `text` in `content/field-test.json`). Nothing in app/ reads it. | **Finish (lane).** Story V3 uses it or drops it. | Story |
| MF-13 | `app/play/experiment-settings.ts:35` `saveExperimentSettings` | Nothing calls the only writer for the "Fighter sprites" experiment switch, so no control can turn sprites off. `play-setup.tsx:360` reads the always-default value. | **Proposal.** Remove the switch with the next `play-setup.tsx` change. That file is behaviour-sensitive (AGENTS.md), so it is not touched here. | Shell / Play setup |
| MF-14 | `app/platform/agent-card-model.ts:9` `CARD_VARIANT`; `app/platform/agent-card.tsx:142` `FRONTS` | Variants A and B of the Field Agent card were never built and both draw C, the variant the owner picked on Dec 12. This is dead indirection, not a hidden feature. | **Finish (lane).** Collapse it to the one front. It touches the shell's user menu (`companion-app.tsx`), so it goes with the shell lane. | Shell / clean code |
| MF-15 | `app/cards/printing-page.tsx:68,142` | Some Second Printing cards say "Preview · not in play yet": the engine does not run their rules (the three blocked cards in the ChatGPT handoff, G2). | **Finish (lane).** The Printing 2.5 errata work (G2). The copy is honest and stays. | Owner / G2 errata |
| MF-16 | `app/cards/printing-page.tsx:69`; `app/cards/card-face-parts.tsx:41` ("Art in progress") | Card illustrations are still being drawn. | **Keep.** The placeholder is honest. Art goes to ChatGPT. | ChatGPT (art) |
| MF-17 | `app/cards/card-frame.ts:6` | The badge and icon shapes are code placeholders "until the hand-drawn files arrive (app/assets/card-frame/)". That folder does not exist. | **Keep.** Art request listed below. | ChatGPT (art) |
| MF-18 | `app/collection/cosmetics.css:41-42` `.wardrobe-preview` | A dead selector: no component renders it. | **Removed here.** | This lane |
| MF-19 | `app/platform/local-toggle.ts:32`; `app/platform/save-manifest.ts:102`; `app/shell/reminder-setting.tsx:1` | Comments point to `app/today/use-app-reminders.ts`, which does not exist. The file is `app-reminders.ts`. | **Fixed here.** | This lane |
| MF-20 | `app/story/story-arc.tsx:135` "N of these chapters are still being written" | No player sees this today: all 168 chapters name a board. | **Finish (lane).** The Story rebuild keeps or drops it. | Story |
| MF-21 | `app/shell/routing.ts` `#case-files` | Fell through to Home instead of Boss Blitz's Cases tab (survey: Screens and names). | **Done on main** (#79). | Shell / routing |
| MF-22 | `app/today/daily-card.ts:7`; `app/home/home-card-of-the-day.tsx:20` | Card of the Day cycles through only 16 distinct cards, and Boss pieces slip into its pool (survey). The Daily Bout redesign replaces it. | **Finish (lane).** | Daily Bout |
| MF-23 | `app/ladder/ladder-stop-panel.tsx:138` "Skip grudge" | The owner decided grudge matches stay unskippable, but the skip button is still there. | **Finish (lane).** | Ladder (Auto / economy lane) |

Small leftovers that are not features: `app/learn/field-manual-page.tsx:55` and `app/collection/lost-and-found.tsx:72` pass no-op callbacks, and the behaviour around them is still correct. Some exports are only used inside their own file, plus tests (`RouteDetailsSheet`, `GRUDGE_STAKES`, `CostMeter`, `HandLayoutPreview`). These are clean-code lane material.

## Hand-offs to the lead

Items in areas other lanes are rebuilding (do not touch here):

- **Story:** MF-08, MF-12, MF-20.
- **Bosses:** MF-09.
- **Economy and Job Board:** MF-04, MF-05.
- **Daily Bout:** MF-10, MF-22.
- **Ladder dice:** MF-11.
- **Shell and routing:** MF-13, MF-14 (MF-21 is done on main in #79).
- **Ladder / Auto:** MF-23.
- **Security, then its own lane:** MF-03.

## For ChatGPT (art/canon)

- **L30 Examiner fighters (MF-06):** four fighter cards and portraits: The Crash Test Dummy, Examiner (DDB-CHR-CORE-042); Alice, Examiner (043); Bob, Examiner (044); Formless, Examiner (045). These need canon approval first (the handoff's A1 notes the four reserved IDs).
- **Card frame badges and icons (MF-17):** the hand-drawn badge set (viewBox 40×42) and icon set (24×24) that `app/cards/card-frame.ts` stands in for, as single-colour SVGs in `app/assets/card-frame/`.
