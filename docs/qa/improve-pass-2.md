# Improvement process, pass 2 (December 18, 2026)

Lane L15 runs the owner's recurring improvement process. Pass 2 is the same chain as pass 1 (one scanner, one designer, one implementer, one reviewer), with a more nitpicky scanner that skipped everything pass 1 found. The lens is the same: a true mobile game first, with desktop and tablet still acceptable.

## Scanner

The scanner played a production build of main at 390x844 and 360x800 with touch, using a fresh save and a Level 30 save. Per pass 1's lesson, it named controls by their accessible names (Playwright `getByRole`) and measured with reduced motion. Besides its own ten findings, the pass carried three items forward: P1-06 from pass 1 and the lead's W1-09 and W1-23.

| ID | Finding | Size | Went to |
|---|---|---|---|
| P1-06 | The first free Quick Duel opens with 2 to 4 blocking screens and systems Orientation never taught | M | **#333** (the basic table) |
| P2-01 | The dock's main button changes meaning under the thumb, so a double tap skips your attack or fires a scene ability | S | **#326** |
| P2-02 | Phone Back closes almost no sheet: Settings, Library Filters, the fighter picker or Collection's "missing" sheet each leave the page | M | **#294** |
| P2-03 | Leaving a pack mid-reveal spends the ticket and hides the pull | S | **#327** |
| P2-04 | A quick K.O. in Fundamentals Exam 1 pays nothing, though the page promised "Exams can earn Merit" | S | **#328**, copy only. The lead kept the 3-round rule and set the wording. |
| P2-05/06/07 | Fight a Friend: a scene change opens over the privacy cover, the phone passes twice per attack, and "Rematch" forgets the friends | M | **#334** |
| P2-08 | One failed page load offline leaves that page broken until a full reload | S | **#292**, then **#325** for its tests |
| P2-09/10 | Search can't find the game's own progression words; some player-facing copy reads like a developer's note | S | **#328** |
| W1-09 | The result's Incident Report tab covers the sentence above it | S | **#290**. Main fixed the overlap first, so this became a clean-up. |
| W1-23 | State colours (HP tiers, disabled, Guarded, the review meter) differ by screen and theme | M | **#293** |

The scanner's notes for other lanes went to the lead:
- the Pack Counter's open button sits below the fold at 390;
- three accessible-name glitches;
- a cut-off exam lesson line;
- Daily Bout goal wording;
- Settings › Motion has no "Full motion" option while the device asks for reduced motion;
- the mat menu offers only Sound.

## Design, build, review

One reviewer checked all nine branches before any PR opened. Its checklist added the lead's storage cases: sign-out and sign-in, an account-slot switch, two tabs, and a stale second device. It found no blockers and seven should-fixes, all fixed before the PRs opened:

| Area | Should-fix |
|---|---|
| Basic table | Tempo and Locations showed ON while dealt off |
| Basic table | The Opponent tab ignored the player's pick |
| Basic table | The full-table note didn't move with the account slot |
| Dock | The settle window swallowed a deliberate select-then-confirm, by finger or keyboard |
| Pack reveal | The "seen" record was per device, while pack serials are per career |
| Pass-and-play | The slip was saved only on Start duel |
| Pass-and-play | Friends' names leaked to the next player on the device |

The lead then reviewed every PR independently:

| PR | Fix | Lead review |
|---|---|---|
| #290 | The folder tab's height is one value (`--mr-folder-tab-h`), and the stylesheet has one components layer. Pixel-identical to main. | Queued, with two nits |
| #292 | A failed lazy page retries in place and loads by itself when the connection returns. If a retry fails while online, the game reloads (only when `shellQuiet`) or offers "Reload the game". | Changes needed (5 items), then queued |
| #293 | HP tiers on every HP bar, a token-drawn layer for every status, one disabled look, a brass review meter. Measured ≥3:1 for every status stroke against every tier, in both themes and both motion settings. | Changes needed twice (7, then 8 must-fix items), then queued |
| #294 | Back closes every sheet, the mat's included. Sheets that open on their own hold no Back entry. A `#save/<code>` load no longer offers itself again on Back. | Changes needed (1 major), then queued |
| #326 | Taps on the dock are held for 450 ms only after a pointer tap that changed the dock. Keyboard input is never held. | Queued |
| #327 | Back closes the reveal. "Your last pack" replays it from the career's own history and pays nothing. | Queued |
| #328 | Progression words find their screens. Copy fixes, including the lead's exact P2-04 wording. | Queued. Owner question IP2-C1: yes, follow up after #313 |
| #333 | A newcomer's first Quick Duel is a basic table (no scenes, Tempo or Combos), against a Student, until The Dummy is passed. The table is data (`newcomerTable`); the engine is unchanged. | Queued |
| #334 | Quick defense by default, with a visible 44px "Defending" switch. The handover holds the screen, Rematch is a real rematch, and the slip is remembered per player. | Queued |
| #325 | The offline-retry tests wait for React instead of a fixed 400 ms (3 of 8 parallel runs failed on main; now 24 of 24 pass) | Merged |

Every PR was merged with main before landing and passed `npm test`, `npm run health` (no number rose) and `npm run build`. UI PRs carry before/after compares in both themes at all six sizes, and every difference is listed as intended. Screenshots are on the `shots/l15-missing` branch under `p2/`. Decisions are in `docs/decisions/improve-p2.md` and `docs/decisions/improve-p2/`.

## What the process learned

- **One reviewer before the PRs, then the lead's independent review, catches different things.** The pass-2 reviewer found storage and slot bugs. The lead found browser-specific risk: WebKit caching a failed module fetch. The lead also found dark-mode contrast and reduced-motion gaps that the implementer's own numbers didn't cover.
- **A token PR must not drop visuals.** #293's first version removed the Rushed and Creased looks and let several statuses fall to about 1.2:1 in dark. The fix is a rule plus a test that computes it from the tokens: one static stroke of every status layer must reach 3:1 against every tier, in both themes, with motion on and off.
- **Fixed waits in tests fail under load.** #292's React tests used a fixed 400 ms settle, and they failed in a full run of another branch. Tests now retry the same assertion for up to 5 s, and a fixed settle is kept only for "nothing happened" checks.
- **Shared files make merge trains slow.** Nine PRs all adding rows to one decisions file conflicted on every landing. From the lead: one decision file per PR (`docs/decisions/improve-p2/<name>.md`). New save records conflict in `digests.json` and `shipped-save-records.json`. Keep the union of the records and re-record the digests; only the save-round-trip case should move.
- **Decision IDs need one owner.** Parallel agents reused IP2-E4, E9, E10 and E11 for different rows. They were renumbered to E12 to E15. A pass should hand out ID ranges up front.

## Not covered, and follow-ups

- **Not seen in a browser:**
  - a real account-slot switch, cloud sync, or a second device (slot and device findings came from the manifest rules and stand-in tests);
  - the offline reload fallback on WebKit (the lead put an iPhone check on the owner's manual checklist);
  - the Quick K.O. result screen (unit-tested);
  - the dock double tap landing on a scene chip;
  - the basic table's graduation after The Dummy, on the final merged builds.
- **Follow-up PRs:**
  - "How to earn tickets" should point at the Booster Ticket entry once #313 publishes the Field Manual batch (IP2-C1).
  - W2-24, the night ink-blue dark mode, which also absorbs #293's follow-ups FV-6 (one Burning orange), FV-8 (the HUD track token) and the Poisoned-bubble rule.
- **Pass 3** (three opinionated scanners; build only where two of three agree) waits for the lead's go-ahead, since usage is tight.
