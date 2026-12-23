# What's new

The owner wants to see each day's changes inside the game. This note records how the What's new sheet works and why.

## Decisions

| # | Decision | Why |
|---|----------|-----|
| WN-1 | The only way to open the sheet is a **What's new** row on the Field Agent card, at the top of the card's list of rows (above the Timesheet). There is no top-level button, no Settings entry, no Desk or search entry. | The brief, and AGENTS.md: personal things live behind the Field Agent menu, and the shell gets no new buttons. |
| WN-2 | The content is data: `content/whats-new.json`, an `entries` list of `{ date, title, body, tryIt? }`, newest first. `body` is 1 to 3 plain sentences. `tryIt` is an optional route hash (`#cards`) that becomes a **Try it ›** link. | A day's notes are added by editing one file. Nobody touches code. |
| WN-3 | `whatsNewProblems` (app/platform/whats-new.ts) validates the file: a non-empty list, a YYYY-MM-DD date, a title, a body of at most 3 sentences, no unknown fields, and dates that never go up the list. `tests/platform/whats-new.test.mjs` fails on any problem, and also when a `tryIt` does not parse to a real page (`parseRoute`) or points at the internal Design Lab. | A bad entry fails CI and never reaches a player. |
| WN-4 | **The unseen dot.** The row shows the shared ember notification dot (`task-dot`, with "(new changes)" for screen readers) until the sheet is opened. Opening the sheet stores the newest entry's key (`date|title`) in `paper-fu-whats-new-seen-v1`. A newer entry brings the dot back, including a second entry on the same day. | The key is the date plus the title, so a later entry filed the same day still counts as new. |
| WN-5 | **Per save.** The mark is a `progress` record, so it moves with the account slot (`movesWithPlayer`) and travels with the save and the cloud copy (newest wins). Each player on a shared browser keeps their own dot. | The brief says "stored per save". |
| WN-6 | **The badge too** (the lead, Dec 22). The Field Agent badge wears the same ember dot, inside its photo's top corner. Outside the frame it was clipped at a phone's right edge and at the top of a landscape phone. The badge's accessible name adds "New updates in What's new." The badge dot and the row dot clear together: one record, one listener list (`app/platform/whats-new-seen.ts`). | Players open the card only to do something else, so a dot on the row alone goes unseen. |
| WN-7 | **Lazy, and the entries never reach the shell.** The badge only needs the newest entry's key. The build writes that key as `virtual:whats-new-newest` (vite.config.ts), using the same `newestKey` the app uses (`app/platform/whats-new-key.ts`). The shell carries only the key, the seen record and the dot hook. The entries load with the sheet: `app/platform/whats-new-sheet.tsx` + `.css`, its own lazy chunk. A test pins that the shell-side modules never import the JSON. | The bundle budget. Shell JS gzip went from 248003 to 248207 bytes (+0.2 KB: the badge dot), still 242.4 KB of 250. Shell CSS +17 bytes. The card chunk is 4.4 KB gzip (was 4.0). The sheet chunk is 1.8 KB JS + 0.6 KB CSS gzip, with the entries. |
| WN-8 | The sheet is the shared `FileSheet`: Paper surface, a bottom sheet on a phone and a centred dialog from 861px, a 44px ✕ and **Got it**, Escape, the Tab trap, and focus returned to the row. Phone Back closes it too. It is drawn *beside* the card's `<dialog>` in React's tree, not inside it. The card stays open underneath, and when the sheet closes, focus goes back to the row. | React sends a portal's events up the component tree. If the sheet were drawn inside the card, the card's Tab trap and its `cancel`/`close` handlers would catch the sheet's events. Escape would then close the card as well. |
| WN-9 | Entries are grouped under their day ("Tuesday, December 22", in the reader's locale, read at noon UTC so no time zone moves the date). Each entry is an index slip: an ink edge, an offset paper shadow, and an ember **Try it** link at 44px. Every colour is a token, so light and dark use the same rules. No green. | This is the Paper-Fu language, and light and dark are equal. |
| WN-10 | **Try it** goes to its page and closes the sheet and the card. Focus then goes to the badge, which is how the card already closes. | It works the same way as the card's Reward history link. |
| WN-11 | **Only what's live, in a player's words** (the UX desk, Dec 23). An entry describes only what is on main now. Each entry lists the merged pull requests it describes in `prs`, and the validator requires that list. `npm run whats-new:check` asks GitHub (through `gh`) that every listed pull request is merged. It is online, so it runs by hand when the file changes, not in the offline test tier. Entries use the words a player uses ("no fighter shown twice", "Auto can now win most Routine jobs"), not engine or review terms. | The first draft listed the Daily Bout as one screen. #429 merged, but the Daily still scrolls on main; the one-screen Daily is #512, still open. A merged title is not always what a player sees. |
| WN-12 | **Steady shots.** The shots harness (`scripts/probes/shots.mjs`) files What's new as opened on its newest entry (`WHATS_NEW_READ`, from the same `newestKey`). The badge dot therefore never changes a route's shots, now or when an entry is added. `--whats-new-unseen` leaves it unopened for a shot of the dot itself. | Other lanes compare shots against main (AGENTS.md). A dot that came and went with the content file would show up in every one of those diffs. |

## The first entries (2026-12-22)

The seed is the day's **merged** pull requests, said the way a player sees them. Most of the day's merges are internal: CI, tests, perf budgets, engine calibration and Story floors. Those aren't listed. The visible changes are listed:

- Story: Auto can answer routine events, if you turn it on, and one tap after a watched bout (#528).
- The result fits a phone held sideways (#527).
- Daily Bout: Auto plays for the challenge (#505), and says what it pays (#503).
- Job Board: Auto floors per tier and every contract retuned (#507).
- Faster taps on the phone hand (#509, #438, #387).
- Watched fights: the auto-close holds on **Stay** (#501).
- Numbers you can read at 4x (#508).
- The K.O. moment (#500, #411).
- The reel's payoff beat (#485).
- Story on Auto takes the gameplay stops (#496, #502).
- Phone screens: Story case picker (#499), Card Library (#492), Collection Series (#474), Ladder sign-up (#443).
- Home as one screen (#446).

Not listed, because they were still open when this was written: Settings (#511), the Wardrobe (#513), the Personnel Files (#481), and the Daily Bout (#512) as phone screens. Add an entry for each one when it merges.
