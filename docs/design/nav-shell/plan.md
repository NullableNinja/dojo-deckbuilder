# App shell build plan: Thumb Tabs bar, Command Desk menu, Field Agent ID card, sign-in

*For Tommy, Dec 11. This is a design study: no repository was changed. The clickable prototype is `recommended/` (serve the folder, open `index.html`). The visual summary is `gallery.html`. Code references are to `origin/main` at 5be22767 unless a branch is named.*

---

## 1. What we are building (your pick, Dec 11)

| Part | Comes from | What it is |
|---|---|---|
| **Bottom bar** (phone, tablet) and **left rail** (desktop) | Thumb Tabs | Five tabs: **Home · Story · ▶ PLAY · Cards · Desk**. Play is the only ember control in the chrome, a stamped tab raised above the bar. Each page belongs to exactly one tab: the tab is filled ink-blue on its own page and outlined on a deeper page in it, so the old "Run lights up on Play" bug cannot happen. On desktop the same five become a 236 px rail with the brand, search and a Clearance meter at its foot. |
| **The Desk** (the one menu) | Command Desk | Opened by the Desk tab (or the rail). A full-screen sheet on ledger-grid paper: search first, a "pick up where you left off" strip (or the running auto battle), then four drawers (Play, Today, Collect, Learn) of art tiles with live notes. On phones you swipe between drawers or tap their tabs; on desktop all four sit side by side. The Desk tab closes it again: one close control. |
| **Locked modes** | Command Desk | Each drawer shows its open modes, then **one** sealed tile (the next to open: grey art, SEALED tape, brass LV seal, "Opens at Level 10 · 9 levels to go"), then the rest as small "Also sealed" chips. Tapping any of them opens a sealed-envelope sheet with the way forward. Nothing is hidden, nothing is a dead end, and a Level 1 player sees 3 sealed tiles instead of 11 grey rows. |
| **User menu** | Thumb Tabs ID card **or** Case File flip badge **or** both merged | The top-right badge (photo, level, and the account state in words: *Not on file*, *On file*, *Saved here*) opens your **Field Agent ID card**. Three finished variants are in the prototype (`?card=a|b|c`); see section 4. |
| **Sign-in and account** | Command Desk's Badge Office, rebuilt | Lives **on and behind the ID card**, never in Settings. Every state is designed: pitch, e-mail, check your inbox, link not sent, filing, welcome back (merge), link failed, signed in, sync trouble, offline, delete with confirm, signed out elsewhere, no-cloud build, framed page. Google and Discord buttons slot in above the e-mail field. |
| **The 30-second reminder** | All three, fixed | A memo from the Badge Office under the badge, at the **top** of the screen (the auto-battle pop-up owns the bottom). Its Sign in opens the same ID card at the sign-in step. |
| **Page tabs** (left/right paging from the pages study) | Pages study, made quiet | Collection, Settings, Story acts and friends keep the swipe pager, but the tabs are now plain labels with an ink-blue underline on the open one: no manila folder tabs, no ember edges. Only the Desk's four drawer tabs keep the paper-tab look. |

**Not used, as you asked:** Command Desk's user popover and Case File's top folder tabs.

**Judges' complaints, fixed:**
- **Settings is one tap from the ID card** in every variant (a Settings button on the card's front, at y = 357–443 on a 390×844 phone; it was off-screen at y = 1053 in Thumb Tabs).
- **The reminder is honest for a new player.** No made-up numbers. A player with no finished match sees *"Been here before? Sign in to bring your file to this device. New here? Sign in any time; everything you earn follows you to every device."*
- **No snooze legal text** in the reminder; the snooze is explained once, in the toast after "Not now".
- **Keyboard dismissal keeps focus**: Not now / × / Escape move focus to the badge (verified in `recommended/shots/checks.json`).
- **The reminder and the auto-battle pop-up never stack**: reminder at the top, pop-up at the bottom.
- **Not a generic form**: sign-in happens on your agent's own card, with stamps that change as you go (AWAITING SIGNATURE, LINK SENT, FILING, ON FILE).

---

## 2. The sign-in reminder: exact rules

**It only exists when all of these are true** (otherwise it never shows):
1. Cloud sign-in is configured: `readCloudConfig()` in `app/platform/cloud-config.ts` is not null. That means `VITE_SUPABASE_*` are set, the key is the public (anon/publishable) key, and the build is not the offline package (`MODE === "offline"`) or `file://`.
2. The player is signed out: `useCloudStatus().state === "signed-out"` and `signedInHere()` is false.
3. The page is not framed (`framedPage()` is false).
4. The player has not chosen "Don't ask again", and no snooze is running.
5. It has not already shown during this visit (session storage).

**When:** after **30 seconds of visible time** on the site (time with the tab hidden does not count; changing pages does not reset it). Then it waits for a calm moment.

**It never interrupts. It waits while any of these is true** (re-checked 4 times a second):

| Blocker | How the app knows |
|---|---|
| A match is live (any mat, including a taken-over auto battle) | `route.page === "playtest"` and every mat route; the auto-battle pop-up while expanded |
| A tour or tutorial is running | `orientationStatus()` in `app/learn/orientation-launch.ts`, the first-match spotlight |
| A pack is being opened | `app/collection/pack-ceremony.tsx` registers with the busy registry |
| Any modal, sheet or dialog is open | the busy registry (below); safety net: any `dialog[open]` or `[aria-modal="true"]` in the document |
| The Desk, the ID card, search or a sealed envelope is open | they register with the busy registry |
| The player is typing | focus is in an input, textarea, select or contenteditable |
| The player tapped, scrolled or pressed a key in the last 2.5 s | a passive input listener |
| The tab is hidden | `document.hidden` |

After the last blocker ends it waits another **5 seconds** to settle. If something opens while the reminder is showing, the reminder steps aside and comes back after it closes. A running auto battle in the pop-up does **not** block it: the player is browsing.

**Where:** under the badge at the top right, full width minus 16 px on phones. It is a labelled region announced once through a polite live region. It **never takes focus**; it sits right after the header in reading order.

**What it says:**
- Player with progress: **Keep your progress safe.** "Level 14 and 320 cards live only in this browser. Sign in once and they follow you to every device." [Sign in] [Not now] ×
- Player with no finished match: **Been here before?** "Sign in to bring your file to this device. New here? Sign in any time; everything you earn follows you to every device."
- From the second reminder on, a quiet "Don't ask again" link.

**Snooze schedule** (stored per device; read and written in try/catch):

| Action | Effect |
|---|---|
| Not now, ×, or Escape inside it | 1st time: back in **3 days**. 2nd: **7 days**. 3rd and later: **30 days**. A toast says *"Okay. We'll ask again in 3 days. Sign in any time from your ID card, top right."* The memo folds into the badge (skipped under reduced motion) and the badge pulses once. Keyboard focus moves to the badge. |
| Sign in, then closed the card without finishing | Counts as Not now, with no extra toast |
| Don't ask again | Never shown again. Sign-in stays on the ID card and in Settings. |
| Signed in (anywhere) | Never shown again; the snooze record is cleared |
| Signed out on purpose | Snoozed 3 days, not counted as a Not now |
| Storage blocked (private mode) | At most once per visit |

**Sign in** opens the ID card straight at the sign-in step (the same experience the badge opens).

---

## 3. How Settings and the account move under the user menu

- **The badge opens the ID card.** The card's front has **Settings · Packs · Saves** as one-tap buttons, the account strip (*Not on file → Sign in*, *On file · synced 2 min ago → Account*), and Lighting (Device / Light / Dark, 44 px, keeps "follow my device").
- **Sign-in and the account live behind the card** (the Badge Office). Settings › Account & saves keeps a short account card whose button opens the ID card at the right step, so there is still exactly one sign-in experience.
- **Settings tabs** become *You · Look · Play · Account & saves* (today the last is "Your saves"). AGENTS.md is kept: there is no standalone Settings button anywhere in the shell; the crumb reads "Field Agent › Settings".
- **Removed from the menu:** the economy dashboard, the duplicate Collection / Personnel / Replays links (they live in the Desk), the second link into the same Settings page, and the read-only "Accent: Ember" row.
- **Copy fixes:** Settings › You "No account. No backend." becomes "Saved in this browser. Sign in to keep it on every device." (only when cloud is configured). Toasts that say "Field Agent menu" say "your ID card, top right".
- **Agent names:** the card shows the generated handle (*Lacquered Falcon #6611*) from the platform branch's `app/platform/agent-name.ts`; Settings › You offers "Roll a new name" and "Type your own".

## 4. The three ID cards (owner's choice)

| | A · Thumb Tabs card | B · Case File flip badge | C · merged (recommended) |
|---|---|---|---|
| Opens as | a sheet dropping from the badge, with a header "Field Agent · Your file" | a badge on a woven lanyard from the top-bar badge | a clipped ID card on a steel clip, dropping from the badge |
| Front | ink band, taped, photo with a stamp (LOCAL ONLY / ON FILE), name and #number, Clearance, Merit bar, "Lv 15 opens Quarterly Review"; then Settings · Packs · Saves, account strip, Lighting | ink band, photo with tape, name, quip, agent number, brass level ring, Merit bar, account strip, **Settings** and **Packs** buttons, barcode | Thumb Tabs' face (stamp on the photo, next-unlock line) + Case File's object (clip slot, agent number, barcode); account strip, Settings · Packs · Saves, Lighting |
| Sign-in | the sheet pages to the Badge Office under a compact copy of the card whose stamp changes | the badge flips; the back is the Badge Office | the card flips; the back is the Badge Office with a mini photo whose stamp changes |
| Height on a 390×844 phone (signed out) | 570 px | 460 px card (535 px with the lanyard) | 480 px |
| Settings button, from the top of the screen | y = 357 | y = 443 | y = 362 (Thumb Tabs today: y = 1053, off screen) |

C is recommended: it keeps the Thumb Tabs face you liked (the stamp on the photo is the account state at a glance), the Case File object you liked (the flip turns "sign in" into "the back of your own badge"), and it is the shortest front that still has Settings one tap away.

---

## 5. Milestones against the real code

Each milestone is one reviewable PR with before/after shots in both themes at 390, 820 and 1440. Presentation only: no engine, rules data, card IDs or `app/play/play-setup.tsx` contracts change.

### M1 · Shell busy registry (1.5 days)
- **New** `app/shell/shell-busy.ts`: `holdShell(reason) → release()`, `useShellHold(reason, active)`, `useShellQuiet()` (true when nothing is held), plus the `dialog[open]` / `[aria-modal="true"]` safety net. Framework-free core, a tiny React hook on top.
- **Adopt it in** `app/ui/modal-dialog.ts` (`openModal` / `useModalDialog` hold while open, which covers most sheets at once), `app/ui/focus-trap.ts`, `app/collection/pack-ceremony.tsx`, `app/learn/orientation-launch.ts` (tour), `app/shell/unlock-reveal.tsx`, `app/story/scene-reveal.tsx`, `app/replay/ko-comic.tsx`, the search palette in `app/shell/companion-app.tsx`, and the mat routes. The other `aria-modal` components (`card-inspector`, `career-payroll`, `clash-table`, `combo-offer-sheet`, `detail-modal`, `face-off`, `fight-log-dialog`, `friend-table`, `kata-mat`, `loadout-panel`, `personnel-page`, `quick-duel-table`, `story-runner`) either go through `modal-dialog.ts` or call `useShellHold`.
- **Toast lane rule:** `PaperToastStack` in `app/shell/companion-app.tsx` hides (and queues) while the shell is held; z-index drops from 1100 to the new scale.
- **Tests:** `tests/shell/shell-busy.test.mjs` (hold/release counting, nested holds, quiet signal, the DOM safety net with a stub document).

### M2 · One place list (1 day)
- **Rewrite** `app/shell/site-navigation.ts`: each place gets `{ page, label, owner: "home"|"story"|"play"|"cards"|"desk"|"agent", drawer: "play"|"today"|"collect"|"learn", unlock }`, one name each (Home, Quick Duel, Corporate Ladder, Card Library, Boss Blitz, Fight a Friend, Instant Replay, Settings). Drop `mobileBottom`, `mobileBottomIcon` and `mobileRelatedPages`.
- Unlock levels come from the platform branch's `app/play/mode-unlocks.ts` / `content/modes.json` (this milestone waits for `platform` to merge, or reads a stub until then).
- **Tests** in `tests/shell/site-navigation.test.mjs`: every route has exactly one owner tab; every Desk place has one drawer; no place is listed twice; Instant Replay is in the Desk; every lock level matches `content/modes.json`.

### M3 · Thumb bar, desktop rail and top bar (3 days)
- **Replace** `ThumbBar` and the header block in `app/shell/companion-app.tsx` (lines ~602 and ~1000–1016 today) with `app/shell/shell-bar.tsx` (bar/rail) and `app/shell/shell-top.tsx` (brand or back, title and crumb, search, badge).
- **Delete** the old shell CSS in `app/ui/globals.css`: the ~11 overlapping header/drawer/profile `@layer` blocks, the hard-coded header colours (`#f7f0df`, `#fffaf0`, `#e2c98e`), `.thumb-bar*`, `.index-button*`, `.gameplay-menu-tab` and the reading-progress `progressbar`. New styles go in `app/shell/shell.css` using tokens only, with one z-index scale (top bar 30, dock 34, toasts 36, reminder 38, bar 40, Desk 44, dialogs in the top layer). Clean up the matching selectors in `app/mat/mat.css`, `app/shell/mobile-pages.css`, `app/mat/tablet-mat.css`, `app/mat/match-hand.css` and `app/forge/card-forge.css`.
- **In a match:** the bar hides (as today); the mat's own "☰ Menu ▾" tab is replaced by a compact top bar whose Desk button opens the Desk over the paused match.
- **Tests:** `tests/shell/shell-nav.test.mjs` (Playwright, like `scripts/lib/app-shell.mjs`): `aria-current="page"` on exactly one tab and `"true"` on the owner of a deeper page; Play on `#play` lights Play, not the Ladder; no control under 44 px; no horizontal scroll at 320, 390, 820, 1440 in both themes.

### M4 · The Desk (3.5 days)
- **Replace** the Index drawer (`#mobile-menu`, `.dojo-index*`) with `app/shell/desk.tsx`: search (the existing combobox from `app/shell/search.ts` moves inside, with synonyms: run → Ladder, boss fight → Boss Blitz, glossary → Field Manual, sign in → ID card), the live strip (continue, or the running bout from the auto-battle pop-up branch's `app/mat/live-bout-dock.tsx`), four drawers from M2, sealed tile + chips + sealed-envelope sheet (restyle `app/play/mode-gate.tsx` from `platform`), the Clearance strip.
- Drawer tabs use `app/ui/page-tabs.tsx` and `app/ui/pager-swipe.ts` (desk variant). The Desk is a non-modal dialog with `inert` on the page; the bar stays live so the Desk tab closes it. Escape clears search, then closes; focus returns to the Desk tab. On a phone tap, focus goes to the open drawer's tab (no keyboard pops up); `/` and Ctrl/⌘K open it with search focused.
- **Tests:** drawer swipe and arrow keys; the sealed tile is always the lowest-level sealed place; a Level 1 Desk shows exactly one sealed tile per drawer; Escape order; focus return.

### M5 · The Field Agent ID card (2 days, for the one variant you pick)
- **Replace** the `user-menu-panel` block in `app/shell/companion-app.tsx` with `app/platform/agent-card.tsx` (front) using `useModalDialog` (focus trap, Escape, return to the badge, `aria-expanded`). The badge's accessible name includes the level and the save state in words.
- Front: identity (name and #number from `app/platform/agent-identity.ts` on `platform`), Clearance and Merit from the career store, next unlock from `mode-unlocks.ts`, Settings · Packs · Saves, the account strip from `useCloudStatus()`, Lighting tri-state (`app/platform/user-preferences.ts`).
- Variant B or C adds the flip (the hidden face is `inert` and `aria-hidden`; reduced motion swaps faces instantly).
- **Tests:** Settings reachable in one activation from the opened card; focus trap (30 Tabs, 0 leaks); Escape returns to the badge; reduced motion has no animation; Lighting keeps "Device".

### M6 · The Badge Office: sign-in and account on the card (2.5 days)
- **Refactor** `app/platform/cloud-account.tsx` into `app/badge-office.tsx` (the steps) plus a short Settings card. Keep every security rule exactly:
  - **Framed page:** no sign-in, Sign out or Delete buttons at all (`framedPage()`), only "Open Paper-Fu in its own tab".
  - **Offline package / file:// / no config:** `readCloudConfig()` returns null, the account strip says *Saved on this device*, and nothing cloud-related is downloaded (`cloud-runtime.ts` stays lazy).
  - **Secret keys refused:** `readCloudConfig()` already rejects `sb_secret_*` / `service_role`; nothing in the UI reads keys.
  - Social buttons only for providers listed in `VITE_AUTH_PROVIDERS`.
- Steps and their copy (all in the prototype): pitch, e-mail error, **check your inbox** ("Open the link in this same browser, on this device"; resend countdown 60 s; use a different e-mail), link not sent (offline / rate limited), filing, **welcome back** (merge summary: higher counts and every card from both, newest copy for the rest, a backup kept first, matching `cloud-sync.ts`), welcome (new), link failed, signed in (stamp, last synced, Sync now, Sign out, Download my data), sync states from `useCloudStatus()` (`working`, `offline`, `attention` with the conflict/rate-limited/too-large messages from `cloud-runtime.ts`), signed out elsewhere, **delete** with a checkbox confirm and "Download my data first".
- `finishSignIn()` in `cloud-runtime.ts` reloads after a merging first sync; after the reload the card opens once at "Welcome back" (a one-shot session flag).
- **Tests:** extend `tests/platform/cloud-sync.test.mjs` and add `tests/career/badge-office.test.mjs`: no account buttons when framed; nothing rendered or imported when `cloudConfig` is null; providers follow `VITE_AUTH_PROVIDERS`; resend is disabled for 60 s; Delete stays disabled until the box is ticked; every `CloudState` maps to a step.

### M7 · The 30-second reminder (1.5 days)
- **New** `app/platform/signin-reminder.ts` (framework-free: visible-time clock, `reminderBlocker()` returning the first reason it must wait, the snooze store as a save-manifest record so it is backed up with the save) and `app/platform/signin-reminder.tsx` (the memo, fold-into-badge, toast).
- **Tests:** `tests/shell/signin-reminder.test.mjs` with a fake clock: never without config, when framed or signed in; waits for 30 s of visible time; each blocker in section 2 holds it; 5 s settle; 3 → 7 → 30 days; "Don't ask again"; once per visit; new-player copy has no numbers; a Playwright check that it never takes focus and that keyboard dismissal lands on the badge.

### M8 · Quiet page tabs, lanes and verification (3 days)
- **Page tabs:** add the quiet style to `app/ui/page-tabs.tsx` (underline tab, state hint, sticky strip, ‹ › only when the row overflows). Coordinate with the pages study's M2 so this ships once; the Desk keeps the paper-tab variant.
- **Bottom lane:** the auto-battle pop-up (`--pf-dock-space` on `auto-reel`) sits above the bar; page padding adds bar + dock height; toasts move to a top lane under the bar and hide while any overlay is open.
- **Verification:** `npm run build` and `npm test`; light and dark at 320, 390, 820 and 1440; keyboard-only pass; screen-reader pass (VoiceOver and NVDA); reduced motion; touch targets; check for green styling, dead selectors and overlapping cascade layers (AGENTS.md); regressions in search, navigation, modals, toasts and the live field test.

## 6. Estimate

| Milestone | Days |
|---|---|
| M1 Busy registry | 1.5 |
| M2 One place list | 1 |
| M3 Bar, rail, top bar, CSS clean-up | 3 |
| M4 The Desk | 3.5 |
| M5 ID card (one variant) | 2 |
| M6 Badge Office | 2.5 |
| M7 Reminder | 1.5 |
| M8 Quiet tabs, lanes, verification | 3 |
| **Total** | **18 working days (about 3.5 weeks) for one developer**, plus a review stop with you after M3 and after M5. |

Building all three ID cards for real would add about 2 days; we suggest you pick one from the prototype instead.

**Order and dependencies:** M1 and M2 first (nothing visible changes). M3 + M4 replace today's four navigation systems in one go. M5–M7 need the `platform` branch merged (mode unlocks, agent names) and are where sign-in becomes visible. M8 coordinates with the auto-battle pop-up (`auto-reel`) and the pages study.

## 7. Risks

- **Two studies touch `page-tabs.tsx`.** Ship the quiet style once, from whichever lands first.
- **The busy registry must be adopted everywhere** or the reminder could land on a modal. The DOM safety net (`dialog[open]`, `[aria-modal="true"]`) catches stragglers; the test lists every `aria-modal` component.
- **The shell CSS clean-up is the riskiest step** (11 layered blocks, 43 more selectors in `playtest.css`). M3 deletes before it adds, and the Playwright shell test guards every route in both themes.
- **Sign-in must not ship before the deployed build has `VITE_SUPABASE_*`.** Without it the reminder, the strip and the Badge Office simply say "Saved on this device", which is correct.

## 8. Agent names (your question)

The random name + number generator exists, but **it is not online yet**. It is being written right now in the `platform` worktree (`app/platform/agent-name.ts`, `app/platform/agent-identity.ts`, `app/platform/screen-name.ts`, `content/agent-names.json`, `tests/platform/agent-names.test.mjs`; uncommitted as of 22:41 today). It deals names like *Ancient Badger #9769*, *Lacquered Falcon #6611* or *Expedited Shredder #5409* (about 180 × 180 word pairs × 9,999 numbers), filters typed names through a moderation list, and never renames a profile once dealt. It is a local identity, not the account key (the key is the sign-in's user id), and a profile still on the old default name is dealt a generated one when it lands. So you can sign in before it ships, but if you want your account to start with a generated name, wait until `platform` is merged and the site is rebuilt with sign-in configured.
