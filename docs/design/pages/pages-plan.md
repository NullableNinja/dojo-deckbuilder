# Phone pages plan: shorter pages, folder tabs, one Field Manual

*For Tommy, Dec 11. This is a design study only: no repository was edited. The plan builds on `audit.md` (measurements; retired in the Dec 12 cleanup, in git history) and `design.md` (the system and the prototypes). The visual version is `gallery.html` in this folder.*

---

## Part 1: in plain English

### What you asked

> "Several of the pages are MANY pages long to look at in a phone… what can we do to trim down the pages… scrolling right/left will come in handy, we can play up the file folder thing a little bit to leave SOME of the length."

### What we found

We loaded all 27 pages on two phone sizes, in light and dark, as a brand-new player and as a veteran. The pages have grown since the outside review:

| Page | Outside review | Today, iPhone-size (390 wide) | Today, small phone (360 wide) |
|---|---|---|---|
| Glossary | — | 9,465 px · **11.2 screens** | 12.2 screens |
| Personnel Files | — | 7,118 px · 8.4 screens | 9.2 screens |
| Official Rulings | — | 6,056 px · 7.2 screens | 8.0 screens |
| Collection | 3,843 px | 5,758 px · 6.8 screens | 7.8 screens |
| Kata Problems | — | 4,993 px · 5.9 screens | 6.6 screens |
| Card Library | 3,922 px | 4,540 px · 5.4 screens | 5.4 screens |
| Home | 3,827 px | 4,519 px · 5.4 screens | 6.0 screens |
| Ladder (veteran) | 2,156 px | 3,720 px · 4.4 screens | 4.9 screens |

A "screen" is one phone's height. A phone loses 129 px of every screen to the top bar and the bottom tab bar, and every page also ends in the same 190 px footer.

**The pages that already turn sideways are already short.** Settings, Quick Start, the Fundamentals, Case Files, the Forge and the Backstory all use the left/right pager you asked for (decisions 200, 228, 233), and all of them come in under 3.5 screens. The long pages are long for three reasons:

1. **Reference and lists stacked in one column.** That means 57 glossary cards, 41 fighter folders, 27 rulings and 12 sealed puzzles.
2. **The same thing printed again and again.** The career card (Clearance Level, Merit, stubs, Diploma) appears on three pages. Personnel shows "Bronze Seal 0%" 39 times. Rulings has 27 "Read the ruling" buttons.
3. **New words have no home.** The Glossary has none of Merit, Clearance Level, Booster Ticket, Ticket Stub, Foil, Gold Star, Forge Five, Momentum, Breakthrough, Learned Combo, Auto styles, Durability or the Care Package. You cannot search for "Merit" anywhere on the site today.

Light and dark come out exactly the same height on every page, so length is one problem in both themes, not a dark-mode problem.

### What we propose, in three moves

**1. Every long page becomes one manila folder with index tabs.**
At the top you see a short title line, then a row of folder tabs that stays put while you scroll. Each tab is one topic. You swipe the folder left or right, or tap a tab, exactly like the Fundamentals case file. Each tab carries a small typed note that says where you stand, not what the tab is: "3 tickets", "Level 14", "2 of 6 solved", "Sealed". The open tab is raised with an ember edge, and a paper sheet is taped inside the folder. Every tab gets its own link, so `#collection/record` opens straight to your Dojo Record.

> Collection becomes **Packs · Dojo Record · Unlocks · Wardrobe**. Personnel becomes **Your files · Seals · Archive**. Kata Problems becomes **Form I · Form II · Form III · Rewards**.

**2. Each tab shows the one thing first. The rest is one tap away in a pull-up sheet.**
The Collection's Dojo Record tab shows your level, your Merit meter and the next three levels. "All 30 levels" and "How Merit is earned" open as a sheet that slides up over the page. You still see the page above it, and ✕ or Escape puts you back. Lists that grow as you play show at most eight items, and the rest sit behind "Open the file". Repeated sentences become a key that is said once: three little seal dots on each portrait plus one "How seals work" tab, not 39 copies of "Bronze Seal 0%".

**3. One Field Manual replaces the Glossary, Official Rulings and House Rules.**
It is a single reference folder with one search box and six tabs:

| Tab | What is in it |
|---|---|
| **Terms** | The 57 rules words grouped into five topics as tappable chips, plus the five that are missing today (Belt, Location, Tempo, Learned Combo, H.I.Y.A.H.) |
| **Rewards** | "What a match pays" in one table, then Merit, Clearance Level, Diploma, Booster Ticket, Ticket Stub, Foil, Foil Sheet, Gold Star, Forge Five, Fighter Upgrade, Wardrobe, Seals |
| **On the mat** | Momentum (with its meter drawn), Learned Combos, Breakthrough, Auto battle, Take over and the five Auto styles |
| **Modes** | "Not sure what to play?" and every mode with its pay rule in one line |
| **House rules** | The 11 rules as one-line rows. Durability and Care Package link back to where they show up |
| **Rulings** | The Two-Minute Table Judge first, then the 27 rulings in 9 topics |

Anywhere a defined word appears (a page, a card, the mat, the Bulletin), it gets a dotted underline. Tap it and a small taped **slip** opens beside the word with one line of meaning and **Open** for the full entry. On the mat the match keeps running behind the slip. The Full Rules stay a book of their own, but their hover cards now point into the Manual.

### Before and after (prototype, small phone, 360 wide)

| Page | Today | Prototype | Target |
|---|---|---|---|
| Glossary → Manual › Terms | 12.2 screens | 2.4 | ≤ 2.5 |
| Personnel Files | 9.2 | 1.2 | ≤ 1.5 |
| Official Rulings → Manual › Rulings | 8.0 | 1.6 | ≤ 2.5 |
| Collection | 7.8 | 1.2 per tab | ≤ 1.5 per tab |
| Kata Problems | 6.6 | 1.3 per tab | ≤ 1.5 per tab |
| Home | 6.0 | 1.6 (**over its own budget; see below**) | ≤ 1.5 |
| House Rules → Manual › House rules | 5.2 | 1.6 | ≤ 2.5 |

Not prototyped yet, but planned: Card Library 5.4 → ≤ 2.5; Forge Workshop 5.9 → ≤ 1.5; Ladder 4.9 → ≤ 1.5 (and it stops growing); Settings › Your saves 4.8 → ≤ 1.5; Jobs 3.9 → ≤ 1.5; Duel 3.2 → ≤ 1.5.

**What you keep:** some length on purpose. Reading (a Backstory chapter, a Story Mode page, a Full Rules chapter) may run up to 4 screens per tab, because reading is meant to scroll.

**What this changes in the game:** nothing. Every step is presentation only. Card IDs, rules data, the engine and the mat's behaviour are untouched. The only new words are the 26 Manual entries, and they wait for your approval.

---

## Part 2: the rules every phone page follows (the screen budget)

Measured on the **smaller phone (360×780)** with the top and bottom bars counted. The full table and reasons are in `design.md` §5.

| | Rule | Limit |
|---|---|---|
| B1 | No page, tab or sheet is ever longer than this, for any player at any progress | 4 screens |
| B2 | Task pages (Play, Daily, Duel, Jobs, Review, Replay, Search) | ≤ 1.5 screens, main button above 0.85 |
| B3 | Hubs and folder tabs (Home, Collection, Personnel, Kata, Forge, Settings) | ≤ 1.5 per tab, title plus tabs ≤ 0.35 |
| B4 | Reference tabs (Manual, a Full Rules chapter) | ≤ 2.5 per tab, search within 0.5 |
| B5 | Reading (Backstory chapter, Story Mode page) | ≤ 4 per tab |
| B6 | Nothing grows with progress: at most 8 items inline, the rest behind "Open the file" | 8 |
| B7 | Said once: a block on two pages lives on one. A sentence repeated 3+ times becomes a key | — |
| B8 | No hero art on phone reference, hub or list pages | — |
| B9 | Phone footer is one line | ≤ 48 px |
| B10 | Toasts are for events, not lasting state. "Booster Ticket waiting" becomes a note on Home and a dot on the Field Agent avatar | — |
| B11 | Targets 44 px or more; tab hints at least 4.5:1 contrast in both themes | 44 px |

---

## Part 3: route by route, in priority order

Priority mixes pain (length × how often a player lands there) with risk (who else is building there). Heights are at 360 (veteran). "Owner team" marks a page another team is changing right now, where this work must be handed over or sequenced, not done on top of theirs.

| # | Route | Today | Target | What changes | Owner team / dependency |
|---|---|---|---|---|---|
| 1 | `#glossary`, `#rulings/official`, `#rulings/house` → **`#manual`** | 12.2 / 8.0 / 5.2 | ≤ 2.5 per tab | One Field Manual, 6 tabs, one search. Old links redirect | Pages study (this plan) |
| 2 | `#personnel` | 9.2 | ≤ 1.5 per tab | Your files · Seals · Archive. 8 portraits + "All 41 files" sheet. The open file keeps its six sections as the one allowed nested folder | Pages study |
| 3 | `#home` | 6.0 | ≤ 1.5 | Match `future-01-dojo.png`: hero, Today, the Story Mode / Case Files band, one career stamp, then one small folder of Bulletin · Card of the day · Forge Five. Cut the second "The mat is waiting" block | Coordinate with the **nav bar / menu** work (task 101) and the **tutorial** (task 93), which anchors to Home elements |
| 4 | `#collection` | 7.8 | ≤ 1.5 per tab | Packs · Dojo Record · Unlocks · Wardrobe. The only copy of the Dojo Record. Level track and Merit table become sheets | **Collection & packs team** (task 94) is rebuilding packs and the Merit shop. Hand them the folder spec; do not edit in parallel |
| 5 | `#kata` | 6.6 | ≤ 1.5 per tab | One Form per tab. A sealed Form is one card, not six. Rewards tab | Pages study |
| 6 | `#cards` | 5.4 | ≤ 2.5 | Search first. The 7-line printing explainer becomes one line with **Second Printing** as a term. Browse / Packs as folder tabs. Fix the `reading 'cards'` console error (a bug, own PR) | **Card faces team** (task 92) owns the card face; this only touches the page around it |
| 7 | `#forge/workshop` | 5.9 | ≤ 1.5 | Gold Stars as one summary card. "a Gold Star pays" ×12 becomes a column header. 8 refine rows + a "Refine any card" sheet. The ten-modes paragraph becomes a Manual link | **Forge team** (task 97). Hand over the spec |
| 8 | `#ladder`, `#duel`, `#jobs`, `#fundamentals`, `#review` | 4.9 / 3.2 / 3.9 / 3.8 / 1.4 | ≤ 1.5 | One **roster strip** (sideways portraits, current pick first, "All 41 ›" opens the Personnel index sheet). Duel shows it once per seat, not three times. Jobs says "Take the job / Send a crew" once as a key | Pages study. The Fundamentals keeps its case file (decision 228) |
| 9 | `#save`, `#settings` | 4.8 / 4.8 | ≤ 1.5 per tab | "Back up now" first (retired Dec 12 with the automatic backups). Career on file becomes the career stamp. Settings stays behind the Field Agent menu | Pages study. **Settings is the first user of the phone pager variant** (milestone 1) |
| 10 | `#campaigns/story` | 4.7 | ≤ 1.5 per act | Acts as folder tabs. "How you play it" becomes a sheet | **Story Mode team** (task 88) is overhauling this page. Spec only |
| 11 | `#rules` | 6.7 | ≤ 4 per chapter | Already paged by chapter. Keep the chapter select sticky like the folder strip; hover cards point into the Manual | Pages study |
| 12 | Every page | +190 px | ≤ 48 px | One-line phone footer: Field Manual · Credits · version | Pages study |
| — | Mat (Quick Duel, phone mat) | — | — | Term slips for Momentum, Breakthrough, Learned Combo, Auto styles and Take over. No paging on the mat, ever | Coordinate with the auto-battle pop-up work (task 98) and Second Printing on the mat (task 30) |

Already fine, leave alone: Play, Daily, Search, Case Files, Replay, the Backstory, Quick Start.

---

## Part 4: milestones (one sitting each)

Each milestone is one PR on its own branch. It ships with before/after screenshots at 360 and 390 in both themes, passes `npm run build` and `npm test`, and is checked on a real phone. Milestones 1–3 come first because everything else builds on them.

### M1 · Phone budget harness (report only)
Port `scripts/crawl.mjs` into the repo as `scripts/measure/phone-budget.mjs`. It loads every route and every folder tab at 360×780 and 390×844, fresh and veteran, light and dark, and prints the table. `npm test` runs Node's test runner without a browser, so this is a separate script (`npm run budget`) with Playwright as a dev dependency, not part of `npm test`.
**Done when:** it reproduces `audit.md`'s heights within ±2%, writes a JSON report, and measures **each tab's own content height**, not the document height (see critic note 6).

### M2 · Phone variant of `PageTabs`, shipped on Settings
Add `route` (each tab is an address; a tab turn *replaces* the history entry), `sticky` (the strip stays under the header) and overflow steps to `app/ui/page-tabs.tsx`, plus the manila CSS variant. `usePager` and `pager-swipe.ts` stay unchanged. First user: Settings, which is 4.8 screens at 360 today.
**Done when:**
- `#settings/look` opens the Look tab and the hash wins over sessionStorage.
- Back leaves Settings in one press.
- Tabs never clip mid-word (decision 201).
- The ‹ n of N › counter shows from 5 tabs (decision 233).
- A focused panel is never hidden under the sticky strip (scroll-padding).
- Reduced motion turns pages with no slide.
- Every Settings tab is ≤ 1.5 screens at 360.
- `tests/shell/pager-swipe.test.mjs` passes and `tests/shell/site-routing.test.mjs` covers the new tab addresses.

### M3 · Sheets, the career stamp, the one-line footer, the ticket note
Add a `FileSheet` on `app/ui/modal-dialog.ts`, with a max of 86dvh, focus trap and focus return. Render it outside the paged panel, or mark it `data-pager-ignore`, so a swipe inside a sheet never turns the folder behind it. Add a `CareerStamp` that links to the one Dojo Record, the phone footer at ≤ 48 px, and change "1 Booster Ticket waiting" from a toast into a Home note plus an avatar dot.
**Done when:**
- Every route is 140 px shorter.
- No toast covers the first screen for a fresh player.
- Escape, scrim tap and ✕ close a sheet and focus returns to its opener.
- The Field Agent menu is unchanged, and no new Settings button is added.

### M4 · Field Manual shell with today's data
Add the `#manual/<tab>/<entry>` route with Terms, House rules and Rulings, built only from existing data (`app/data/rules.json` glossary, house rules, rulings). Add redirects: `#glossary` and `#glossary/<term>` → `#manual/terms/<id>`; `#rulings/official[/q]` → `#manual/rulings[/q]`; `#rulings/house[/q]` and the legacy `#house-rules[/q]` → `#manual/house[/q]`. Add a `manual` result type in `app/shell/search.ts`, and update the Rules hub in `app/shell/site-navigation.ts`.
**Done when:**
- Every old link in the redirect test lands on the right entry.
- Site search finds every glossary term, ruling and house rule under the Manual.
- Each tab is ≤ 2.5 screens.
- No new copy has been added.

### M5 · Field Manual vocabulary (after your approval)
Add `content/field-manual.json` for the 26 new entries (Rewards, On the mat, Modes, and the 5 missing rules words), validated by a test the way `rules.json` is. The Rewards numbers are **read from `content/packs.json`**, never typed into the page, because decision 209 already changed the pay once.
**Done when:**
- "Merit", "tickets", "XP" and "Tempo" each find the right entries.
- The three Tempos are filed apart.
- Every entry you have not approved still shows the "draft" stamp, or is held back.

### M6 · Term slips everywhere except the mat
Generalise the Full Rules hover card (`app/learn/rules-reader.tsx`) into `<Term id>`: a button with a dotted underline that opens a slip (gist, tab, Open). Apply it on the Card Library (Durability on the Wear price, Second Printing), Collection, Home, Play step 3 (house rules) and the Bulletin.
**Done when:**
- The first use per panel is underlined and later uses are not.
- The slip is keyboard reachable and Escape returns focus to the word.
- Hover opens it on desktop after the existing delay.
- It never sits under the header or thumb bar.
- It is legible in both themes.

### M7 · Personnel Files as a folder
Tabs: Your files · Seals · Archive. Keep the existing open-file address `#personnel/DDB-CHR-CORE-001` and add a section: `#personnel/DDB-CHR-CORE-001/record`. Do not switch to the prototype's name slugs, because old links and the Bulletin's "employee of the week" link use IDs.
**Done when:**
- Every tab is ≤ 1.5 screens for fresh and veteran players.
- The "All 41 files" sheet searches and filters.
- The drawer-to-file animation still plays, or fades under reduced motion.
- Previous/next file still works.

### M8 · Kata Problems as a folder
`#kata/<edition>/<form>`. Open on the first unsolved Form. A sealed Form is one card with a progress meter.
**Done when:**
- Every tab is ≤ 1.5 screens.
- The first playable puzzle sits above 0.6 screen.
- Old `#kata/2nd` links still open the Second Printing.

### M9 · Home to the approved mockup
**Done when:**
- Home is ≤ 1.5 screens at 360. The prototype is 1.63, so merge the ticket note and the career stamp into one row, or tighten the hero on small phones.
- The hero action sits above 0.45 screen.
- The lower folder holds Bulletin · Card of the day · Forge Five.
- The tutorial's anchors still resolve.

### M10 · Collection as a folder (with the Collection team)
Either the Collection team builds it from this spec, or it comes after their merge.
**Done when:**
- Packs · Dojo Record · Unlocks · Wardrobe are each ≤ 1.5 screens.
- The series strip scrolls without turning the folder.
- "How Merit is earned" is one tap from the first screen.

### M11 · One roster strip
A shared `RosterStrip` on Ladder, Duel, Jobs, Review (and the Workshop through the Forge team).
**Done when:**
- None of those pages grows with progress.
- Duel's "Start the friendly" is above the fold.
- The strip is a sideways scroller marked `data-pager-ignore`, with keyboard arrows and a visible focus ring.

### M12 · Card Library, Save, Jobs, Full Rules polish, then make the budget strict
Card Library search first, Save "Back up now" first, Jobs key, sticky chapter select. Then switch `npm run budget` from reporting to failing on B1–B4 and B6, and run a final pass of both themes, 360/390/tablet/desktop, keyboard and reduced motion.
**Done when:** every route passes the budget for fresh and veteran players in both themes.

Specs only, handed to their teams: Story Mode acts as tabs (task 88), Forge Workshop (task 97), mat slips (tasks 30 and 98).

---

## Part 5: risks and how the plan handles them

### Deep links
- **Old links must keep working.** People have `#glossary/Guard`, `#rulings/official/DDB-RUL-006`, `#house-rules`, `#personnel/DDB-CHR-CORE-014` and `#kata/2nd` in bookmarks, the Bulletin, search results and the rules hover cards. `routing.ts` already has the pattern for this (legacy `#house-rules` → Rulings, legacy `#campaigns/<fighter>` → Story Mode). Every redirect gets a row in `tests/shell/site-routing.test.mjs`, and the redirect rewrites the address bar with `replace`, so Back does not bounce.
- **History spam.** A tab turn *replaces* the history entry, so ten swipes do not take ten Backs to leave. A sheet with an address (`#manual/rewards/merit`) pushes one entry, so Back closes it, which phone users expect.
- **Two sources of truth.** Today a tab is remembered in sessionStorage. With addresses, the hash wins on load, and storage is used only when the hash names no tab.
- **Glossary term names.** Terms such as "Focus Cost" or "H.I.Y.A.H." need stable IDs in the Manual, with the old name-based link mapped to them.

### Search
- The site search (`app/shell/search.ts`) has six result types today and none of them covers economy or mat words. Add `manual`, and route glossary, ruling and house-rule results to their Manual addresses, so there are not two copies of each result.
- Aliases matter on a phone: "XP" → Merit ("never in-match XP"), "tickets" → Booster Ticket, "stubs" → Ticket Stub.
- **Tempo is three things** (the Auto style, the Field setting the Bulletin suspends, and "Tempo Advantage"). The Manual files them apart and the Bulletin labels the Field one. Renaming the Auto style is your call (question 3).
- Content behind a sheet or a non-open tab must still be findable. Search results deep-link to the tab or sheet, and the browser's find-in-page will not see unopened tabs, which is acceptable only because the Manual has its own search.

### Accessibility
- **Sticky chrome eats the small phone.** Header 63 + strip 52 + thumb bar 66 = 181 px of a 780 px screen (23%). Keep the strip only as tall as a 44 px target needs. Use `scroll-padding-top` so a focused item is never hidden under it (WCAG "focus not obscured"). Check at 200% text size that tab labels wrap to two short lines instead of clipping.
- **Tabs inside tabs.** Allowed one level deep only (Personnel › one fighter's file). Each tab list gets its own accessible name ("Personnel Files sections", "Auntie Parry's file"), so screen readers do not hear two identical "tab list"s.
- **Page turns.** Focus moves to the new panel and a polite announcement says "Page 2 of 4, Dojo Record". This already exists (decision 200); the phone variant must not lose it.
- **Slips are not tooltips.** A slip holds a button (Open), so it is a small non-modal popover tied to the word with `aria-expanded`/`aria-controls`, not `role=tooltip`. Escape closes it and returns focus.
- **Colour is never the only cue.** Terms use a dotted underline, seals use letters (B/S/G) and the active tab uses position and an ember top edge. Dark manila inactive tabs measure 4.6:1, which is the floor, so do not darken them further.
- **Reduced motion.** No page slide, no sheet slide-up, no slip wobble and no smooth scroll.

### Swipe conflicts
- **The mat is never inside a pager.** Slips on the mat are taps, not swipes. The hand fan is already `data-pager-ignore` (`phone-mat.tsx`, `quick-duel-table.tsx`). Critic note 5 below: the Momentum slip currently covers the End turn and Take over buttons; on the mat it must dock away from the action buttons.
- **The Forge.** The Forge is a paged route and its scene editor is already `data-pager-ignore` (`forge-scene-view.tsx`). Sliders and inputs are covered by `OWNS_DRAGS`. Any new sideways control there (pose rail, prop rail) needs the same mark. This is the Forge team's call, and the plan only flags it.
- **Sideways strips inside a folder** (Collection's series strip, the roster strip, the Manual's chip rails, a wide Rewards table) must carry `data-pager-ignore`, or a swipe meant to scroll them turns the page.
- **Sheets.** If a sheet's DOM sits inside the paged panel, a swipe inside it bubbles up and turns the folder behind it. Render sheets outside the panel or mark them ignored (milestone 3).
- **Desktop trackpads.** Decision 233 turns pages with a two-finger sideways swipe. Wide tables and rails need the same exemption there.
- **iOS back gesture.** The 24 px edge dead-zone stays.

### Working alongside other teams
- Collection, Forge, Story Mode, the tutorial and card faces are being built by other teams right now. This plan hands them specs for their pages (Collection, Workshop, Story Mode acts) and only builds the shared pieces (pager variant, sheet, stamp, footer, Manual, slips, roster strip). The tutorial's spotlight anchors must survive Home and Collection moving content into tabs and sheets: each milestone checks that its anchors still resolve.

### Reversing an earlier decision
- Decision 233 kept **Home, the Glossary, the Job Board, the Personnel drawer, the Kata page and Rules as scrolls on purpose.** This plan pages four of those. That reverses part of a decision you approved, so it needs your yes (question 1).

### Desktop and tablet
- The prototypes are phone-only. On tablet and desktop the folder tabs show in full without the ‹ › steps, the Manual can show its search results beside the entry, and sheets become centred dialogs. Each milestone checks 768 and 1360 widths in both themes, not just the phone.

---

## Part 6: critic notes on the prototypes (fix in the build, not blockers)

1. **Tab labels are clipped mid-word** at the strip's edges ("ERMS", "HOUSE RUL", "ON THE M"). Decision 201 says phone tab rows keep whole words. Snap the first visible tab to the start and fade only the trailing edge.
2. **The Manual's 6 tabs show about 2½ at a time** and there is no "n of 6" counter. Add the counter that every other 5+ tab pager has (decision 233), or reconsider 6 tabs (question 2).
3. **Home measures 1.63 screens at 360**, over the 1.5 budget it sets for itself. It needs about 100 px less (milestone 9).
4. **Personnel addresses use name slugs** (`#personnel/auntie-parry/record`), but the live app uses IDs (`#personnel/DDB-CHR-CORE-001`). Keep IDs.
5. **The mat slip covers the End turn / Take over buttons.** Rule T6 keeps slips off the header and thumb bar. Add the mat's action buttons and the hand to that list.
6. **Short tabs report the same height** (Collection: 951 px on every tab at 390). The folder panel has a minimum height of a full viewport, which does not subtract the page head, so every folder page scrolls about 107 px even when its tab is short. Subtract the head in the build, and have the budget test measure the panel's content.
7. **The audit says the Glossary's A–Z rail scrolls away, but decision 194 says it is sticky.** That may be a regression. The Manual replaces the rail, so this only matters if the Glossary ships again in the meantime.
8. Draft entries are stamped "New entry · draft wording". Keep that stamp in the build until each entry is approved.

---

## Part 7: questions for Tommy

1. **Paging pages we chose to keep as scrolls.** Decision 233 kept Home, the Glossary, Personnel and Kata as scrolls. Is it OK to turn Personnel, Kata and the Glossary (as the Manual) into folders, and cut Home down to one screen and a half?
2. **The Field Manual.** Do you like the name, or would *Employee Handbook* or *Department Manual* fit better? Are 6 tabs OK, or should Rulings stay its own page linked from it?
3. **Tempo.** Rename the Auto style (for example "Pace") to end the clash with the Field setting, or keep the labelling fix?
4. **Home's lower folder.** Bulletin · Card of the day · Forge Five: right, or should one of them leave Home?
5. **The 26 new Manual entries.** Do you want to review them as one list, or one at a time like card copy?
6. **How much length to keep.** Is "up to 1.5 screens for a hub tab, 2.5 for a reference tab, 4 for reading" the right amount of folder, or do you want even less scrolling?
7. **Order.** Start with the Field Manual (biggest win, no other team involved), or with Home (the page every player sees first)?

---

## Files

- `pages-plan.md`: this plan. `gallery.html`: the same story with screenshots, in light and dark.
- `audit.md` (retired, in git history), `design.md`: the measurements and the system.
- `audit/`: before screenshots (fold PNGs, full-page JPEGs). `proto/`: prototypes. `proto/shots/`: after screenshots. `review/`: review contact sheets.
- Measured on origin/main 8f15b65e (audit) and checked against 4dae6286 (Dec 11, read-only) for routes, pager and search code.

*Dec 12: the static prototypes (`prototype/`) and their screenshots (`shots/`) were removed from the repository once
M1-M6 were built (they remain in git history at fc51bdf). The Field Manual is live at `#manual`; its data is
`app/learn/field-manual.ts` and `content/field-manual.json`, and `npm run budget` measures every page against Part 2.*
