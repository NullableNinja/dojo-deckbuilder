# Phone page layout system: folders, summaries, one Field Manual, a screen budget

Design study for Tommy's Dec 11 question: *"several of the pages are MANY pages long to look at in a phone… what can we do to trim down the pages… scrolling right/left will come in handy, we can play up the file folder thing."*

This is a proposal, not a build. No repository was edited. The prototypes are static HTML using the real Paper-Fu tokens: `proto/tokens.css` is a verbatim copy of the `@layer tokens` block in `app/ui/globals.css`. The measurements come from `audit.md` (origin/main 8f15b65e). origin/main has since moved to 7c0d1a12, which does not change the conclusions.

**Open:** `proto/index.html` links every prototype. Add `?theme=dark` or `?theme=light` to any page. Screenshots are in `proto/shots/`: 54 states at 390×844, each in light and dark.

---

## 1. The problem in one picture

`proto/shots/length-board-before-after.png` draws each page to scale, with a rule every phone screen: today's page on the left (veteran profile), the prototype on the right.

| Page | Today (screens at 390) | Prototype, longest tab | How |
|---|---|---|---|
| Glossary | 11.2 (12.2 at 360) | **2.0** (Manual › Terms) | Becomes the Field Manual's Terms tab, as a chip index with the entry in a sheet |
| Personnel Files | 8.4 | **1.2** | 8 portraits plus "All 41 files" in a sheet; seals said once; Archive as a list |
| Official Rulings | 7.2 | **1.4** (Manual › Rulings) | The Two-Minute Table Judge first, then 27 rulings grouped into 9 topics |
| Collection | 6.8 | **1.1** per tab | Four tabs (Packs, Dojo Record, Unlocks, Wardrobe); the level track and Merit table move to sheets |
| Kata Problems | 5.9 | **1.2** per tab | One Form per tab; a sealed Form is one card, not six |
| Home | 5.4 (6.0 at 360) | **1.5** | Matches the approved `future-01-dojo.png`; Bulletin, Card of the Day and Forge Five share one folder |
| House Rules | 4.7 | **1.4** (Manual › House rules) | 11 one-line rows; each rule opens in a sheet |

Every prototype state measures **1.0–2.4 screens at 360×780**, with no sideways scroll. Light and dark give identical heights.

Three causes account for nearly all of today's length, and the system answers each one:

1. **Reference and list material is stacked in one column**: 57 glossary cards, 41 folders, 27 rulings, 12 puzzles. → *Folder tabs and sheets.*
2. **The same blocks appear on several pages**: the career card ×3, the printing explainer ×2, "Bronze Seal 0%" ×39. → *Said once, linked everywhere.*
3. **Vocabulary has no home**: Merit, Clearance Level, Momentum, Durability. → *One Field Manual, with terms you can tap.*

---

## 2. Part one: folder-tab paging (the existing pager, phone variant)

Each long page becomes **one manila folder with labelled index tabs**. There is one topic per tab. You swipe the folder left or right, or tap a tab. This is not a new component: it is `app/ui/page-tabs.tsx` and `app/ui/pager-swipe.ts`, already used by Settings, Quick Start, the Fundamentals, Cases, Forge and the Backstory. Every page that already uses them is under 3.5 screens today. The prototype (`proto/pf.js`, folder section) copies their numbers and rules exactly: 50px swipe or a 20px flick at 0.5px/ms, 1.5× sideways bias, a 24px edge dead-zone for iOS back, arrow, Home and End keys, focus moving to the new panel, a polite live announcement, and no slide under reduced motion.

### Anatomy (phone)

```
┌ site header (63px, fixed) ─────────────────────────┐
│ // EYEBROW                                         │  page head: eyebrow, title, ONE line,
│ TITLE                          [2nd|1st]           │  optional segmented control. No hero art.
│ One sentence that says what this page is for.      │  ≤ 0.35 screen in total
├ ‹ │ TAB · hint │ TAB · hint │ TAB · h… │ › ────────┤  folder strip, 52px, STICKY under the header
│▓▓▓ manila panel ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓│
│ ┌ paper sheet, clipped in: THE ONE THING ┐         │  summary first (Part two)
│ └────────────────────────────────────────┘         │
│ ─ SECTION LABEL ───────────────────────────        │  up to 8 rows or tiles
│ [ row ][ row ][ row ]                              │
│ ┄ OPEN THE FILE ›  (dashed, opens a sheet) ┄       │
└ thumb bar (66px, fixed) ───────────────────────────┘
```

### What changes compared with today's `PageTabs`

| | Today | Phone variant (proposal) |
|---|---|---|
| Tab row | Wraps or scrolls, then scrolls away with the page | **One row that scrolls sideways and sticks** under the header (`--ph-strip: 52px`). You always see where you are and where else you can go. The active tab scrolls into view. Both ends fade (a mask) so it is clear more tabs exist |
| ‹ › steps | Shown from 5 tabs (`PagerSteps minPages`) | **Always shown when the row overflows**, as 44px buttons at both ends of the strip, never on a separate row |
| Tab label | `label` + optional `hint` | Same API. The hint is *state*, not description: "3 tickets", "Level 14", "2 of 6 solved", "Sealed" |
| Address | Remembered in sessionStorage | **Each tab is an address**: `#collection/level`, `#manual/rewards/merit`, `#personnel/auntie-parry/record`. Turning a tab *replaces* the history entry, so Back leaves the page rather than walking back through tabs. The hash, not storage, wins on load |
| Look | Index dividers | Manila folder: `--pf-manila` panel, raised tab with an ember top edge for the active one, tape and dog-ears on the clipped paper |
| Nesting | Supported (inner pager wins) | Allowed **one level deep** only: Personnel › a fighter's file has its own tabs. Never a folder inside a folder inside a folder |

This adds three props to `PageTabs`: `route` (hash sync), `sticky`, and `steps: "overflow"`. It also adds one CSS variant. `usePager` stays untouched.

### When a page should become a folder

- It has **two or more topics a player visits separately** (Collection: opening packs ≠ checking your level).
- Or it is **reference**, read by dipping in (Manual, Rulings, Kata).
- Not when the page is one task (Daily, Duel, Replay): those get shorter, not tabbed.
- **3–6 tabs.** Over 6, merge or move something out. The Manual has 6 and is the ceiling.

---

## 3. Part two: summary first, "open the file" for detail

Every tab opens on **the one thing you need**, a paper sheet clipped into the folder. Detail lives one tap away in a **sheet**: a bottom sheet over the page, never a new page.

| Tab | The one thing (first screen) | Open the file (sheet) |
|---|---|---|
| Collection › Packs | Your series, "Open pack · 1 of 3 Booster Tickets" | Browse all cards (→ Card Library) |
| Collection › Dojo Record | Clearance Level, a Merit meter, tickets, stubs, Gold Stars, the next 3 levels | All 30 levels · How Merit is earned (→ Manual › Rewards) |
| Collection › Unlocks | "Next: Sensei Ducktape, 175 Merit away" + the next 4 | All 41 fighters · Bosses · Forged cards |
| Personnel › Your files | Played recently (4) + Waiting for you (4) | All 41 files, with search and filter chips |
| Kata › Form I | The next unsolved problem with **Solve it** | The other 5 problems as rows, on the panel |
| Kata › Form II (sealed) | One "Sealed" card with progress "2 of 4 solved" | — (the 6 sealed puzzles are not listed) |
| Manual › any tab | The one table or paragraph you need on that tab | Each entry, as a sheet with a copyable link |

### Sheet rules

- Use a native `<dialog>` through `app/ui/modal-dialog.ts` (`openModal`, `useModalDialog`), which already has a fallback for old phones. That gives focus trapping, Escape, a scrim tap to close, and focus returned to the opener.
- Height is at most **86dvh** (`--ph-sheet-max`), so the page stays visible above it and the player knows where they are. A grab handle and a 44px ✕ sit in the head; only the body scrolls (`overscroll-behavior: contain`), and an optional foot holds the primary action ("Play as Auntie Parry", "Copy link", "Done").
- A sheet has an address when it is worth sharing (`#manual/rewards/merit`); otherwise it does not.
- A sheet never opens a sheet. A link inside a sheet goes to its tab and closes the sheet.
- It slides up 0.22s, and simply appears under reduced motion.

### Said once, linked everywhere

- **One Dojo Record.** The career card (Clearance Level, Merit, stubs, Diploma) lives only in **Collection › Dojo Record** ("the only copy"). Home and Settings › Your saves get a one-line **career stamp** (`.career-stamp`: a level seal, "Dojo Record · Purple Diploma", "4,200 Merit · 175 to Clearance Level 15", ›) that links there. On Home that saves about 1.5 screens.
- **A repeated sentence becomes a key.** "Bronze Seal 0% / Silver Seal 0%" ×39 becomes three seal pips per portrait, plus the Seals tab that explains them once. "Sealed until this Form opens" ×12 becomes one sealed card per Form. "Win all of any one of these fighters' chapters…" ×9 becomes one line at the top of the Archive.
- **One printing line.** The 7-line "Your matches deal the First Printing" explainer (Cards and Collection) becomes one line with **Second Printing** as a tappable term, plus the `2nd | 1st` switch in the page head.

---

## 4. Part three: one Field Manual

The Glossary, Official Rulings and House Rules merge into **one reference folder** with search: `#manual`. The Full Rules stay a separate reader (`#rules`), because they are a book, not a reference, but their hovercards point into the Manual.

### Tabs (139 entries in the prototype)

| Tab | Entries | What is in it | Source |
|---|---|---|---|
| **Terms** | 62 | The 57 glossary words grouped into 5 topics (Fighting · Cards and gear · Focus and Market · Combos · Rounds, Belts and bosses), plus the 5 that are missing today: **Belt, Location, Tempo, Learned Combo, H.I.Y.A.H.** "Your first match in eight words" sits on top | `app/data/rules.json` glossary + drafts |
| **Rewards** | 16 | **What a match pays** (one table: win 100 Merit + 1 Booster Ticket, loss 40 + 1 stub, first win of the day +50, Auto battle 60% up to 750 a day), then Merit, Clearance Level, Diploma, Booster Ticket, Ticket Stub, Starter Kit, Series, Foil, **Foil Sheet**, First/Second Printing, Gold Star, Fighter Upgrade, Forge Five, Wardrobe, Seals, Field Agent | `content/packs.json` (numbers checked) + drafts |
| **On the mat** | 10 | **Momentum** (meter shown), Learned Combo, Learned Combo draft, **Breakthrough**, Auto battle, **Take over**, and the five Auto styles with ATK/GRD/FOC gauges | Mat labels, `content/auto-styles.json` |
| **Modes** | 13 | "Not sure what to play?" then Today (Daily, Quarterly Review, Jobs) · On your own · Learn · With others, each with its pay rule in one line | Mode registry + `content/packs.json` |
| **House rules** | 11 | Off unless picked in Play › step 3. One row each; **Durability** and **Care Package** link back to where they show up | House rules data |
| **Rulings** | 27 | **The Two-Minute Table Judge** first, then rulings by topic (Boss Blitz 10, Tag Team 4, Modes 3, Timing 2…). A topic opens a sheet of collapsible rulings | Rulings data |

### Entry model

Each entry has `{ id, term, tab, topic, gist, meaning, seen[], alias[], draft }`:

- **`gist`** is at most one line (about 140 characters). It is what a slip shows ("Career points from every finished match").
- **`meaning`** is the full entry, shown in the sheet.
- **`alias`** feeds search ("XP" → Merit's "never in-match XP"; "tickets" → Booster Ticket).
- **`draft: true`** marks the 26 new entries. Their wording is a **draft for your approval**, not final copy (AGENTS.md: copy changes one at a time after Phase 1). The prototype stamps them "New entry · draft wording".

### Build note (one-engine rules)

The Manual is presentation over data. Glossary, house-rule and ruling text stays in its canonical files. The new economy and mat vocabulary goes into **one content file** (for example `content/field-manual.json`), validated by a test the way `rules.json` is. No definitions are hard-coded in components, and nothing branches on a card ID.

### Search

- One box at the top (≤ 0.5 screen) searches **all six tabs**: term, alias, gist and meaning. Results show the tab they come from. "Merit" finds 3 entries (it cannot be found anywhere today).
- `app/shell/search.ts` gets a `manual` result type so the site-wide search (`#search`) finds Merit, Momentum and Durability too.

### "Tempo" is three things

The Manual files them apart: **Tempo (style)** under On the mat, **Tempo** as the Field setting under Terms, and **Tempo Advantage** as a rules word. Where the Bulletin says "Tempo has been suspended", the prototype adds "(a Field setting, not the Auto style)". The Auto style might be renamed later (for example "Pace"); that is a question for Tommy, not a design decision.

### Tap any term: slips

Any defined word anywhere (pages, card text, the mat, the Bulletin) can be a **term**: a dotted ember underline. Tapping it opens a **slip**, a small taped paper note next to the word with the term, its gist, the tab it lives in, and **Open** (→ `#manual/<tab>/<id>`).

| Rule | |
|---|---|
| T1 | Underline the **first use per panel** only. A page of underlines is noise |
| T2 | A slip shows the **gist only**, at most two lines. The full meaning is one tap further (the prototype's first Durability slip showed the whole 9-line rule; it now shows the gist) |
| T3 | A slip is **not modal**. On the mat the match keeps running behind it, and a tap elsewhere closes it. Escape closes it and returns focus to the word |
| T4 | A term is a `<button>`: keyboard reachable, Enter opens, 44px invisible tap pad (no layout shift). The colour is never the only cue: the underline is dotted, not just tinted |
| T5 | On desktop, hover opens the same slip after a delay. This is the existing **Full Rules hovercard** (`app/learn/rules-reader.tsx`, `HOVERCARD_*`) generalised to every Manual entry, with economy and mat terms included |
| T6 | The slip positions itself above or below the word, never under the fixed thumb bar or header |

The prototype shows this on the mat (Momentum, Focus, Tempo style) and on the Card Library (Durability, Second Printing): `proto/slips.html`.

---

## 5. Part four: the screen budget (rules for every phone page)

These rules are measured at **360×780**, the smaller phone, and count the fixed chrome. That is the stricter case: 390×844 is about 10% kinder. One "screen" is the viewport height.

| # | Rule | Limit |
|---|---|---|
| **B1** | **Hard cap.** No route, tab or sheet is ever longer than this, for any player, at any progress | **4 screens** |
| **B2** | **Task pages** (Play, Daily, Duel, Jobs, Review, Replay, Search) | ≤ **1.5 screens**; the main action is above **0.85 screen** |
| **B3** | **Hub and folder tabs** (Home, Collection, Personnel, Kata, Forge, Settings) | ≤ **1.5 screens per tab**; page head + strip ≤ **0.35 screen** |
| **B4** | **Reference tabs** (Manual, a Full Rules chapter) | ≤ **2.5 screens per tab**; search ≤ **0.5 screen** from the top |
| **B5** | **Reading** (a Backstory chapter, a Story Mode page) | ≤ **4 screens per tab**. Reading is allowed to be long; it is paged by chapter |
| **B6** | **Nothing grows with progress.** A list that grows (roster, unlocks, forged cards, rulings, solved puzzles) shows at most **8 items** (two rows of four tiles, or 8 rows) inline. The rest goes behind "Open the file" with search | 8 inline |
| **B7** | **Said once.** A block shown on two routes lives on one; the other links to it. A sentence repeated **3+ times** on one page becomes a key or legend | — |
| **B8** | **No hero art on a phone** reference, hub or list page: an eyebrow, a title and one line. Art goes to Home's hero and to the play surfaces | — |
| **B9** | **Footer is one line on a phone** (Field Manual · Credits · version). Today it is 190px on every page | ≤ 48px |
| **B10** | **Toasts never sit on the first screen for state that persists.** "1 Booster Ticket waiting" becomes a link note on Home and a dot on the Field Agent avatar (Settings stays behind that menu). Toasts are for events ("Pack opened"), they auto-dismiss, and they link where they point | — |
| **B11** | **Targets** are at least 44px; tab hints are at least 9px mono at ≥ 4.5:1 (the inactive dark manila tab measures 4.6:1, which is the floor; do not darken the tab) | 44px, 4.5:1 |

**Enforcement:** a Playwright budget test (`tests/phone-budget.*`) loads every route, and every tab of every folder, at 360×780 with a fresh and a veteran profile, in both themes. It fails a build that breaks B1–B4 or B6. The audit crawler (`pages-study/scripts/crawl.mjs`) already does most of this, and the prototype shoot script (`scripts/shoot-proto.mjs`) measures every state against this table.

---

## 6. Page by page (the prototypes)

All shots are in `proto/shots/<state>-390-<theme>.png`.

### Field Manual (`manual.html`): replaces the Glossary, Rulings and House Rules

States: `manual-terms`, `manual-rewards`, `manual-mat`, `manual-modes`, `manual-house`, `manual-rulings`, `manual-entry-merit` (an entry sheet), `manual-search-merit`, `manual-rulings-bossblitz` (a topic sheet).

- **Terms (2.0 screens):** 62 words as chips in five topic groups, so the whole index fits in two screens. Today, reaching "Zone" takes 10.6 screens. A chip opens the entry sheet with its meaning, where it shows up, its link and related entries.
- **Rewards (1.6):** "What a match pays" is the first thing, a 4-row table with tappable Merit, Booster Ticket and Ticket Stub. The chain "Merit › Clearance Level › Diploma · 3 stubs › 1 ticket › 1 booster" is one line. "Pay by mode and difficulty" opens a sheet.
- **On the mat (1.5):** Momentum with its meter drawn, then Learned Combos, Breakthrough, Auto battle, Take over, and the five Auto styles with ATK/GRD/FOC gauges.
- **Rulings (1.4):** the Two-Minute Table Judge as a numbered card, then 9 topic rows with counts. 27 "Read the ruling" buttons become 9 rows.

### Personnel Files (`personnel.html`): 8.4 → 1.2 screens

Tabs: **Your files · Seals · Archive**. One fighter's file is its own nested folder: **Profile · Record · Rivals · Story · Classified · Cases**, with ‹ Cabinet and Next file › to walk the cabinet sideways.

- **Your files:** Played recently (4) and Waiting for you (4) as portrait tiles with seal pips, then **All 41 files · Search** (a sheet with search and the chips All 41 · Played 5 · Seals 4 · Story filed 2).
- **Seals:** "How seals work: said once, not 41 times" (Bronze: play 3 · Silver: win 5 · Gold: win 12, one inside 6 rounds), then "Closest to the next seal" (3 rows).
- **Archive:** one line explains how a case opens, then 9 compact rows ("Case 01 · sealed · 1 fighter's chapters away").
- **A file › Profile:** portrait, one paragraph, Style · Speed · Max HP, and **Play as Auntie Parry** at 0.58 screen.

### Collection (`collection.html`): 6.8 → 1.1 per tab

Tabs: **Packs · Dojo Record · Unlocks · Wardrobe**, with the `2nd | 1st` printing switch in the page head.

- **Packs:** the selected series with its progress, next unlock and **Open pack** (0.42 screen); a sideways series strip (a `data-pager-ignore` rail, so swiping it never turns the folder); 3 recently filed cards; Browse all cards.
- **Dojo Record:** the only copy of the career card, the next 3 levels, then *All 30 levels* and *How Merit is earned*, both sheets. Today the Merit table sits at 5.4 screens; here it is one tap from the first screen.
- **Unlocks:** "Next: Sensei Ducktape · Clearance Level 15 · 175 Merit away", the next four as tiles, then Fighters 41 · Bosses 9 · Forged cards 5 as rows that open sheets.
- **Wardrobe:** what you are wearing (card back, mat frame, title, Diploma), "Open the wardrobe (9 earned, 14 to go)", and where items come from (Kata Problems, Clearance Levels).

### Kata Problems (`kata.html`): 5.9 → 1.2 per tab

Tabs: **Form I · Form II 🔒 · Form III 🔒 · Rewards**, with the printing switch in the head.

- **Form I:** the next problem first, with its difficulty diamonds and **Solve it** (0.44 screen), then the 6 problems as rows (solved ✓, up next, open).
- **A sealed Form** is one card: "Sealed · Interoffice Memos · opens when you have solved 4 in Form I", a 2 of 4 meter, and Back to Form I. The 6 sealed puzzles are not listed.
- **Rewards:** the next reward first ("Problem Solver · 1 more solve"), then the 5-step ladder, then Wear them in your Wardrobe.

### Home (`home.html`): 5.4 → 1.5 screens

It matches the approved `future-01-dojo.png`. The hero (the run in progress, with the mailroom pigeonholes behind Karatesaurus) and **Continue run** sit at 0.41 screen. Then come Today (Daily Bout, The Quarterly Review), the manila Story Mode / Case Files band, the Booster Ticket note (replacing the toast) and the career stamp. Below that, **one** small folder holds **Bulletin · Card of the day · Forge Five**, which were three numbered sections. The second "The mat is waiting" CTA block is cut, because it repeated the hero and the thumb bar.

### Slips (`slips.html`)

- **On the mat:** tap Momentum and a slip appears over the controls ("Hits and Blocks fill it; Combos spend it · Field Manual · On the mat · Open"). The HP bar uses the real mat's gold band, and the belt chips name their belt, so green appears only where a belt *is* green.
- **Card Library:** search is the first thing, the printing explainer is one line, and tapping **Durability** on a Weapon's Wear price explains the house rule where it is used.

---

## 7. The other routes (prescriptions, not prototyped)

| Route | Today | Prescription | Expected |
|---|---|---|---|
| Card Library `#cards` | 5.4 | Search first (B4). The printing explainer becomes one line + term. Browse / Packs as folder tabs. Fix the `reading 'cards'` console error (a bug, separate) | ≤ 2.5 |
| Forge › Workshop | 5.3 | Gold Stars as a summary card. "a Gold Star pays" ×12 becomes a column header. Refine list: 8 inline + "Refine any card" sheet. The ten-modes paragraph becomes a Manual link | ≤ 1.5 |
| Ladder | 2.8 / 4.4 | Fighter picker becomes **one roster strip** (below) | ≤ 1.5, does not grow |
| Settings › Your saves | 4.3 | "Back up now" first. Career on file becomes the career stamp | ≤ 1.5 |
| Story Mode | 4.2 | Acts as folder tabs (Prologue · Act I…VI). "How you play it" becomes a sheet. "0 of N pages filed" goes on the tab hint | ≤ 1.5 per act |
| Duel | 2.9 | One roster strip per seat; the postcard picker is a sheet. "Start the friendly" above the fold | ≤ 1.5 |
| Jobs | 3.6 | "Take the job / Send a crew instead" said once as a key; job rows open a sheet | ≤ 1.5 |
| Full Rules | 5.6 | Chapters are already paged; keep the chapter select sticky like the folder strip. Hovercards point into the Manual | ≤ 4 per chapter |
| Every page | +190px | One-line footer (B9) | −140px each |

### One roster strip (Ladder, Duel, Jobs, Fundamentals, Review, Workshop)

Use **one** component everywhere a fighter is picked: a sideways strip of portrait tiles (`data-pager-ignore`), with the current pick first, recently played next, and the last tile "All 41 ›", which opens the Personnel index sheet with search. It never grows taller with progress (B6), and Duel shows it once per seat, not three times.

---

## 8. Both themes, motion and access (what was checked)

- **Light and dark were built together** from the same tokens. Every state is shot in both themes, and heights match exactly. Dark manila (`#a68d5a` with `#1e180c` ink) measures 5.5:1 on the panel and 4.6:1 on an inactive tab; light measures 7.7:1 and 6.7:1.
- **Green** appears only as a belt colour (a Green Belt chip) and the guard-tinted card band. It is never an action, surface or brand colour.
- **Reduced motion:** no page-turn slide, no sheet slide-up, no slip wobble, and no smooth scroll. Every shot was taken with `reducedMotion: reduce`.
- **Keyboard:** tabs are `role=tab` with roving tabindex, arrows, Home and End. A turn by ‹ › or swipe focuses the panel and announces "Page 2 of 4, Dojo Record". Sheets are native dialogs with focus return. Terms are buttons.
- **Targets:** all controls are at least 44px, including the folder steps, chips, rows, the sheet ✕ and the segmented printing switch. The measurement pass reports no target under 44px, and no console errors.
- **Swipe conflicts:** the sideways series strip and the roster strip are `data-pager-ignore`, so a swipe on them scrolls them and never turns the folder. This matches `OWNS_DRAGS` in `page-tabs.tsx`.

**Known prototype limits:** it is static HTML with no React; the card art in the Library and filed cards is a placeholder; the mat fragment is not the real mat; and Manual entry wording marked "draft" needs approval.

---

## 9. Suggested build order (smallest risk first)

1. **Phone variant of `PageTabs`**: the sticky strip, `route` hash sync, and overflow steps. Ship it on an existing user (Settings) first, so nothing new is at stake.
2. **The screen-budget test** (B1–B6) in CI, reporting only, so every later step shows its numbers.
3. **Field Manual**: `content/field-manual.json` for the new vocabulary (drafts approved by Tommy, one entry at a time), the Manual route, a search result type, and redirects (`#glossary` → `#manual/terms`, `#rulings/official` → `#manual/rulings`, `#rulings/house` → `#manual/house`).
4. **Terms everywhere**: generalise the Full Rules hovercard into `<Term id>` slips, then the mat (Momentum, Breakthrough, Auto styles, Take over).
5. **Collection, Personnel, Kata, Home** as folders, each its own PR with before/after shots in both themes.
6. **The roster strip**, the career stamp, the one-line footer, and the toast change.
7. Turn the budget test from reporting to failing.

Every step is presentation-only. Card IDs, effects, rules data, engine and `app/play/play-setup.tsx` contracts are untouched. New copy is drafted, not shipped, until approved.

## 10. Questions for Tommy

1. **Field Manual** as the name, replacing "Glossary" in the menu? (Alternatives: *Employee Handbook*, *Department Manual*.)
2. Is **6 tabs** acceptable on the Manual, or should Rulings stay a separate page linked from it?
3. Should the Auto style **Tempo** be renamed to end the collision, or keep the labelling fix?
4. Is Home's lower folder (**Bulletin · Card of the day · Forge Five**) right, or should one of them leave Home entirely?
5. Do you want the 26 draft Manual entries reviewed as a batch list, or one at a time as the card copy is?

---

## Files

- `design.md` (this file), `audit.md` (the measurements behind it; retired, in git history).
- `proto/index.html`: the list of prototypes. `manual.html`, `collection.html`, `personnel.html`, `kata.html`, `home.html`, `slips.html`.
- `proto/pf.css` (layout system), `proto/pf.js` (shell, folder pager, sheets, slips), `proto/tokens.css` (verbatim Paper-Fu tokens), `proto/manual-data.js` (139 entries, built by `scripts/make-manual-data.py` from `app/data/rules.json` plus drafts), `proto/roster-data.js`, `proto/track-data.js`.
- `proto/shots/`: 54 state screenshots at 390×844 (27 states × light and dark), `length-board-before-after.png`, and `measurements.json` (390 and 360, heights, primary-action position, small targets, console errors).
- `scripts/shoot-proto.mjs` (shots and measurements), `scripts/length-board.mjs` (full-page shots for the board).
