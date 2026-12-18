# Dojo Deckbuilder | December 17 engineering handoff

**Reviewed December 15, 2026 · Prepared for Tommy Bryant and Claude**  
[Production](https://nullableninja.github.io/dojo-deckbuilder/) · [Repository](https://github.com/NullableNinja/dojo-deckbuilder) · [Audited revision](https://github.com/NullableNinja/dojo-deckbuilder/tree/0cf12438ab0a4828bee6b8c7640a4738015d46a6)

## Start here, Claude

Work only in NullableNinja/dojo-deckbuilder. The deployed HTML build tag matched main at 0cf12438ab0a on December 15. Recheck both on December 17. The handoff date is a starting point. Fit the work to the gates below.

**First deliverable** — Give Tommy one reviewable change that makes the first five minutes feel intentional on a 360 px phone. A new player should be able to choose a guided or regular fight, leave, resume against the right opponent and find the next action without a ragged button row or an obscured control. Prove the improvement in both themes. Then protect the path from first fight through a paid result before expanding the game.

1. Read AGENTS.md, docs/owner-decisions.md, docs/cleanup/README.md and the current PRs. Run the baseline below. Record any findings already fixed and their evidence. If another branch owns a fix, extend its tests or leave a review note in your report.
2. Begin with R1 and U1. Keep test changes separate from player-facing changes. Drive each fix through a failing reproduction, the smallest implementation, and a matching regression check. Return branch, changed paths, before/after views, tests, failures and remaining owner decisions. Do not make Tommy reconstruct the change from a commit log.
3. Proceed in dependency order. Keep release, live database work, changes to game rules and new canon subject to Tommy's direction. This brief authorizes no production deployment, account modification or destructive repository work.
4. Preserve variable names and casing, IDs, existing routes and saves. Keep light and dark equal. Use existing Paper-Fu tokens, pill eyebrows, paper layers, ink-blue structure, ember actions, brass seals and restrained green for safety. Keep Settings behind the Field Agent badge and labs internal. Keep the existing Desk navigation compact. Do not add a Reference Desk or a roadmap page.

**Ownership** — Tommy directs creative and gameplay decisions. Claude leads implementation, responsive design, visual QA and narrative prose. ChatGPT owns architecture proposals, continuity, art direction, sprites and scenery. Hand content over by stable ID, source file and test fixture. Tommy approves changes to canon.

## What to preserve

The strongest moment is the jump from the Night Book into Auntie Parry's case. Steve needs help, the player takes a side and the board immediately has a purpose. Keep the Night Receptionist, chapter-specific objectives and the option to watch or take over. The opening Story board already has its own voice. Protect that specificity later in the campaign.

Keep distinct destinations. Quick Duel gets someone fighting. Story lets the Field Agent live a fighter's testimony. The Corporate Ladder carries a build over seven floors. Today offers a short return visit. Learn answers a question or teaches the next move. When two pages duplicate a pitch, shorten the secondary pitch and link to the existing destination.

## Board for the first planning session

| Priority | Work | Depends on | Close when |
|---|---|---|---|
| First | R1 test integrity and U1 phone controls | Refresh main and inspect active branches | Reproducible tests and paired phone views agree |
| First | U2 resume and G1 reward safety | U1, applicable changes in #62 and #64 | One resume path and exactly one eligible payout |
| Next | G2 errata and coverage | Approved text and target behavior | Each changed ID has legal, illegal and display tests |
| Next | S1 Baron pilot and A1 art review | Canon and roster inventory, R1 for completion evidence | Two connected chapters play through with coherent callbacks |
| Then | G3 balance | Stable rules, boss revision and reward policy | Reproducible comparison plus owner decisions |
| Release | Milestone 4 | Critical defects closed, remaining exclusions documented | Tommy receives a release recommendation with proof |

## Baseline and evidence

The live guest check covered Home, an active Orientation match, Desk and Story. A match started on the retired path survived on the same origin. Production Home showed both Start Orientation Day and Resume the match, and the opponent appeared as “a fighter” even though the mat identified Crash Test Dummy. Treat that as a migration/resume reproduction. A clean production guest needs its own test.

The wider survey ran on a local production build of the matching commit with Chromium 158. A Level 30 test fixture exercised 30 entry addresses at 360, 375, 390, 430, 820 and 1280 px in both themes. Seven fresh-guest entries added 42 observations at 360, 390 and 1280 px. **402 observations, zero document-wide horizontal overflows and zero uncaught page errors recorded.** Internal clipping, focus, reading order and deliberate stacks require separate judgment. Widths were resized in one context per route and theme. Use cold loads at breakpoints before signing off.

- **Dojo-Layout-Audit.csv** records every observation. Opening text can come from a modal. Rows with several controls, line breaks, small rectangles or scroll width differences are triage signals. Inline terms may have enlarged pseudo-element targets. Check hit testing before filing violations.
- **Dojo-Story-Inventory.csv** maps 168 chapters to acts, objectives, local event counts and pinned source folders. Empty gap columns mean no chapter events file. They do not imply a broken chapter.
- **Build** passed. Shell JS measured 249.6 of 250 KB gzip and Story board JS 238.9 of 240 KB. Content validation checked 38 files and 2,306 art files. Pack validation assigned 549 collectible cards once each. Ladder checks passed 500 seeded walks. These are structural checks, not balance results.
- **Fast suite** recorded 2,605 passes, zero failures, three live Postgres skips. All 226 slow tests passed. The full npm run verify pipeline exited successfully, including the production build and workflow check. The additional browser and asset checks below run separately.
- **Browser tests** produced 18/22 passing route cases, eight shell expectation mismatches and a false-positive risk in the Story driver. See R1. The fresh and Level 30 layouts were measured separately from those assertions.
- **Scope** excludes authenticated cloud behavior, real device installs, paid services, completion of every branch, real friend exchanges and a full manual playthrough of each chapter. The high-level survey covers every public route row in app/shell/routes.ts and selected aliases and nested states. Gates and redirects were observed as rendered. A gated screen does not count as a completed flow.

## Work already in flight

These were open on December 15. Check their current state and required checks before writing overlapping changes. No merge recommendation is implied by the titles.

| Review order | Existing work | What to check |
|---|---|---|
| 1 | [#64 · client and cloud changes](https://github.com/NullableNinja/dojo-deckbuilder/pull/64) | Protect unsynced saves. Confirm Migration 3 status separately from the proposed Migration 4. Keep community UI safely unavailable if unconfigured. Never infer deployment from a merged SQL file. |
| 2 | [#67 · Home load reduction](https://github.com/NullableNinja/dojo-deckbuilder/pull/67) and [#65 · engine and tests](https://github.com/NullableNinja/dojo-deckbuilder/pull/65) | #67 reports 232.5 KB on a different base. Test the combined result, import ordering, seeded equivalence and all budgets. Keep optional screens lazy. No budget increases to obtain a pass. |
| 3 | [#62 · owner decisions](https://github.com/NullableNinja/dojo-deckbuilder/pull/62) | Check Quota, Pool, Pay Grades, half-weight Auto rivalry, Story pay, Redo eligibility and landscape dice controls against the new base. Verify receipt totals before tuning rewards. |
| 4 | [#66 · Boss Blitz defaults](https://github.com/NullableNinja/dojo-deckbuilder/pull/66) | New runs use the intended revision. Old saves retain the revision under which they started. Compare Cases, Story and Blitz before editing shared encounters. |

The December 7 roadmap and December 12 backlog are historical inputs. For example, Today already renders, and decisions 418–429 record merged ideas. Reconcile the queue into shipped, open PR, reproducible defect, owner decision and future proposal. Do not repeat the migration, rebuild retired Campaigns or implement the ten ideas again.

## Milestone 1 — Trust the tests and repair first impressions

### R1 · Repair misleading checks first | Release evidence

- **Home and Cards** — Run scripts/probes/route-smoke.mjs at 390×844. Both themes timed out on both routes. Home expects Department Bulletin in a compact layout with a possible reprint notice. Cards expects six .sp-tile elements while the phone starts in List view and displays real records. Test the visible Home state, dismiss the migration notice deliberately, verify list results, then explicitly select Cards and assert tiles. Include a no-results query to prove the test can fail. Preserve the wide Bulletin where applicable.
- **Learn** — scripts/check/shell-check.mjs expects Learn to have aria-current="page" on #fundamentals at 320, 390, 820 and 1440 in both themes. It received "true". app/shell/site-navigation.ts defines #learn as the tab and Fundamentals as its child. Assert page for #learn, true for its child, and exactly one current item. Preserve the screen-reader distinction.
- **Story** — scripts/story/audit-story.mjs logged success at 600 steps on 390 light without a receipt. Its required screens omit the final receipt. The dark run also hit 600 steps and failed to reach bout-card and reel. Different paths may explain the difference. Reproduce with a shared seed before attributing this to theme. The captured generic choice included the chapter menu. Trace repeated screen/action pairs, distinguish Resume board from real choices, and handle the remaining legal actions explicitly. On the full run, a step cap or failure to reach a receipt or arc completion must fail. Keep a bounded smoke run distinct from completion. Verify one payout after reload. This finding concerns the test. It does not establish a gameplay softlock.
- **Asset inventory** — npm run story:assets failed. Regenerate only the generated table with node scripts/story/story-asset-inventory.mjs --write, review the diff, rerun and require a clean second run.

**Exit** — Every revised test passes in the intended state and fails against a deliberately missing control or receipt. Do not suppress errors, increase timeouts as the sole fix, or hide the tested elements.

### U1 · Make action groups predictable | First visual PR

| Reproduce | Evidence | Implementation and acceptance |
|---|---|---|
| Guest Home, 360 and 375 | I know the drill falls below Start Orientation Day as a short left-aligned button. | Inspect app/shell/companion-app.tsx, app/home/home-folder.css and app/ui/globals.css. Use a paired layout when both fit and a deliberate full-width stack when they do not. Test both sides of the changeover. |
| #play first-match dialog, 360 and 375 | Play normally sits alone below Take the guided match. This offer also surfaced on deep links to Cases and Boss Blitz in the Level 30 fixture. | Give both choices aligned edges, preserve the visual primary and keyboard order. Test an actual completed tutorial save separately from a high-clearance fixture. Answering the offer must preserve the requested destination. |
| #ladder first visit, 360 | Not now drops below Clock in as Auntie Parry. The four roster filters also span rows. | Check .hero-card__actions and app/ladder/ladder-roster-search.css. Test long fighter names. Use a balanced 2×2 filter grid if necessary. Keep each label intact. |
| Unlocked #duel, 360–390 | Open an invite wraps at 360, 375 and 390. Pass and play wraps at 360. Both fit at 430. | Inspect FRIEND_WAYS and .friend-ways in app/play/friends-page.tsx and friends.css. Try Pass & play, By link, Open invite. Preserve accessible descriptions and keyboard tabs. If translated or enlarged labels need space, allow equal-height rows. |
| #search/laminate, phone and 820 | Show all 17 cards wrapped on phones. Filters split at 820. | Recheck after fonts settle using one-, two- and three-digit counts. Keep result counts readable. Align the four filters or use two equal rows. |
| Veteran first visit on small screens | The nine-second New card faces toast covered top content on Ladder, Forge, Story and Manual. | Review app/shell/companion-app.tsx and toast layout. Queue cosmetic notices while an introduction, important prompt or dialog has focus. Ensure dismissal works and the update remains discoverable in Settings. |

**Do not solve this with blanket nowrap, clipped text, smaller typography or a second navigation bar.** Check 320, 360, 375, 390, 430, 740×360, 820, 1024, 1280 and 1440 in both themes. Include 200% text enlargement, reduced motion, keyboard and touch. Keep interactive targets at least 44×44 per AGENTS.md. Verify actual hit areas for Today's Night Shift link (252×19 measured), Rules Focus and Market at wide sizes, and Home Merit at 1280. Keep intentional wrapping of tag clouds, art tiles and paragraph links.

### U2 · Resume without conflicting instructions | After U1

Use a new profile, a guest mid-tutorial, a migrated save, a completed tutorial and a level-locked deep link. In app/shell/companion-app.tsx trace homeFighterName, the stored fighter IDs and the hero selection. Test the live sequence Home → Play → Desk → Story while the tutorial is guiding the player. One attempted switch remained on the mat. Determine whether the coach deliberately intercepted it. Make the reason and pause path explicit if so.

**Exit** — One clear next action for each state. The known Dummy is named, a valid match can resume without replacement, completed training does not recur, and a new player can decline training without losing their destination. Back, Escape, switching pages and a reload preserve the correct state. Keep guest progress local by default.

## Milestone 2 — Make the game keep its promises

### G1 · Prove the full loop | After R1, coordinate with #62, #64 and #66

Build a deterministic fixture for each row. Record seed, starting save, mode, input sequence, receipt and ending save. Replay twice and compare. Test interrupted writes using disposable local profiles. Keep the real account and backend untouched.

| Surface | Test the actual player decision | Pass condition |
|---|---|---|
| Quick Duel and results | Also sample Tag Team, Dojo Drama and Standard Clash for seat and targeting behavior. Start by hand, use the Market, inspect a status, switch to Auto, take over and finish. Repeat with a loss, redo and reload. | All legal choices are reachable. A receipt explains manual, watched and skipped turns. Only eligible results pay once. |
| Story, ledger, Night Shift | Start The Dish, make a choice, reload mid-board, enter a fight, take over and finish. Reopen the ledger and return. | The objective, die, choices, HP, rewards and unlock persist. A locked chapter explains what opens it. Preserve the board when switching modes. |
| Ladder, Cases, Boss Blitz | Compare a carried build before and after a floor, a grudge fork and a boss stage transition. Resume an older save. | The route matches its wording. No unintended heal, reroll or version switch. Run the seven-floor sweep with the same seeds after changes. |
| Today, Daily, Jobs, Quarterly | Cross a day boundary and a weekly boundary with one task in flight. Check #daily, #jobs and #review links. | Each link resolves to the correct Today detail. No doubled reward or contradictory “all caught up” message. Explain the next eligible time. |
| Library, Collection, Personnel and Forge | Find a preview, inspect a fighter, open a pack, return to a filtered list, save a draft and reopen it. | Owned, playable, collectible and preview remain distinct. Filters and position survive Back. No duplicate spend or draft loss. Verify undo/cancel on a disposable save. |
| Learn, Fundamentals, Quick Start, Rules, Manual, Search, Backstory | Follow a first-turn prompt, look up Laminate, inspect a linked card and return to play. | Same term and timing at each stop. Search separates cards, terms and rules. No spoiler in unlocked-only content. Returning preserves the active turn. |
| Friends, Replay, Settings and Save | Pass the phone, restore a valid test export, load an invalid code and reopen a replay. Check keyboard focus, privacy screen and offline reload. | Opponent hand stays private. Bad codes leave progress intact. Old saves round-trip or explain any exclusions before overwrite. Opening a replay pays nothing. |

A lost save, unavoidable dead end, concealed mandatory action, illegal outcome or repeat payout blocks release. A suspected defect requires a reproducible fixture before changing game behavior.

### G2 · Printing 2.5 errata | Separate content PRs after rules approval

The current catalog has **650 entries**. The coverage report splits them into 606 running programs, three blocked cards and 41 fighters on their existing abilities. The Library showed 609 non-fighter entries. Packs account for 549 collectible cards. Keep those denominators labelled wherever a count appears. The older 646-card brief predates this build. The checked-in trial summary counts 594 records. The trial script’s current input yields 598 support entries, 595 runnable and three blocked. Its four additional IDs, DDB-BPR-CORE-011 through DDB-BPR-CORE-014, all passed targeted seeded trials here. Refresh the saved report using npm run cards:trial and add an ID-set comparison so future additions cannot disappear from it. Document the support exclusions before comparing totals with coverage.

| ID | Decision needed | Acceptance test |
|---|---|---|
| DDB-CMB-CORE-004 · Blitzed Expectations | Its two-strike condition has no eligible printed multi-strike Attack. Submit a one-attack alternative using an existing resolver. | An eligible hand can use it. An ineligible hand cannot consume the resource. A block and a second attack cannot duplicate the bonus. |
| DDB-LOC-CORE-039 · Policy Reference Library | Remove the obsolete Combo Deck consultation. Preserve the library theme with an approved, reachable choice at a current timing window. | Test declining, paying, private information, turn limit and exit after the required consultations. |
| DDB-LOC-CORE-041 · Mail-Canal Sorting Dock | No current Attack prints Push. Select an existing trigger and explain the intended frequency. | A real hit qualifies. A blocked hit does not. Cover no Gear, empty hand and scene exit. |
| DDB-CHR-CORE-021 · Librarian Lin | Her printed ability still reveals Combos during Ascend. The round-two prompt explicitly includes Lin. Draft a Belt-choice ability and verify the actual fighter resolver first. | An eligible choice happens once. No infinite redraft or stale Combo Deck reference. Keep her separate from the three blocked records. |
| DDB-LOC-CORE-042 and DDB-CHR-CORE-009 | Cross-check Skylight Pitch Terrace and Disco Dojo Dan against current Tempo timing and stacking. | Show the exact first-strike delta, blocked penalty and a mid-round Speed change in tests and player copy. |

Use content/additions/errata/README.md and the live schema. Rebuild Second Printing through npm run editions:build and fighter data through npm run game:generate. Regenerate reports and run targeted seeded trials plus the complete checks. Never hand-edit app/data or silently revive retired rules. Keep card IDs, art and unaffected behaviors stable. The browser, simulator, rules reader, inspector, search, manual and generated references should consume the same definitions. Track discrepancies with an example input, expected legal options and actual output.

### G3 · Balance after behavior stabilizes

The saved docs/BALANCE.md lists Venue Val at 71% and Tia Three Gates and Paper Crane at 35% each over 160 bot games per fighter. Reproduce those matchups on current main before proposing a buff or nerf. Rebaseline the eleven Speed-4 fighters against Speed-3 using mirrored seats and identical seeds. The December 12 brief's 30.2% is historical. Publish matches, confidence intervals, rounds, first-player advantage, longest dry spell and win rate by matchup. Include draw/cycling, tempo, aggression, status, equipment, combo, control and Fortress strategies. Track meaningful choices per turn, exhausted hands, noninteractive loops and whether a counter is realistically obtainable.

Compare four state changes separately — current rules, errata, Speed changes and reward changes. Replay selected outliers by hand. Propose one reversible change at a time. Confirm that human and Auto play stay distinguishable and that progression rewards follow the latest owner decisions. Do not normalize every fighter to one stat line.

## Milestone 3 — Give repeat play a reason to exist

### S1 · Story pilot | Can begin as an editorial brief while R1 is fixed

Use docs/story/BIBLE.md, canon-log.md, events.json, story-package-guide.md and content/story/packages/act-one-invoices. Preserve the approved text-only storytelling, the Night Receptionist, the player's Field Agent role, key testimony order and optional side stories. Resolve any conflict with newer owner decisions explicitly.

The package validator reports **42 arcs, 168 chapters, 296 events, zero errors and 24 warnings**. The 296 includes shared material. The chapter inventory found 20 local events files. Eight meet the volume goals. Twelve contain three events each. The remaining 148 have no chapter-local file. engine/story/package-check.mjs returns early for an empty pool, so a zero-warning result cannot establish narrative variety.

1. **Pilot the Baron.** Read ch-002-1, Three Shows, One Chandelier, and ch-002-2, The Insured Landing. Run each twice and compare with a Parry chapter and ch-002-3, which lacks a local pool. Record shared events, repetition, who speaks, what changes and whether a choice affects the board. Compare choices and consequences, not just text.
2. **Write one connected pair.** Proposed, pending canon review — a coat-check claim ticket contradicts the Saturday booking. Choosing to preserve it changes the evidence available on a later visit. On replay, a different witness recognizes the ticket. Use a real existing condition and consequence or return a schema request. Do not manufacture an unsupported flag or reveal a later culprit.
3. **Use the guide's targets on the pilot.** At least 12 first-run and six replay-only events per selected chapter. Keep every delivery method at or below 40% and at least half the pool consequential beyond a number. Validate script and JSON parity, speaker IDs, event reachability, the possibility of finishing without the optional clue and absence of spoilers.
4. **Expand by evidence.** The 12 deficient pools collectively need 113 first-run and 67 replay-only additions to hit those targets if current entries stay unchanged. This is an estimate of the gap, not an instruction to mass-produce 180 scenes. Review 002, 015, 021, 030, 040 and the Hearing, chapters 1–2 each. Sample one shared-pool chapter per act and decide which warrant bespoke events. Mark intentionally shared chapters explicitly. Protect the Hearing until prerequisite evidence is verified.
5. **Continuity handoff.** Claude drafts the scene, choice and consequence. ChatGPT checks chronology, prior knowledge, fighter voice, repeated jokes, setting and props. Store chapter ID, prerequisites, observable change, callback and approval status. Tommy settles new lore. Test a returning player who has never completed optional testimony.

### A1 · Art and scenery | Start with the pilot's actual screens

The generated asset inventory reports 26 complete WebP folders, seven complete PNG folders and 23 folders without a full set in the “none” category. These are folders, including bosses and variants. **Dojo-Fighter-Art.csv** joins all 41 fighter records to their folders, including the Coupon Carl alias in app/mat/fighter-sprites.ts. Eight have no sprite files there. Start by checking Three Squirrels in One Gi, Tia Three Gates, Venue Val, Wavey Davey and Whirlwind Wynn. Verify the unlock paths and portraits for The Belt Collector, The Nerfhammer and The Rebooter. Confirm alternate actor packs and facing.json before commissioning a single redraw. Steve and El Pollo Rojo already appear in the WebP group. Custodian Kwon and Auntie Parry appear in the PNG group. Counts do not establish visual consistency.

- First review the seven PNG sets against the approved portraits and 32-pose contract. Check right-facing orientation, baseline, canvas, hand and foot continuity, silhouette, transparent edges and visual drift. Confirm pose-ID equivalence in the loader before converting anything. Numbered PNGs take precedence over WebP in the current runtime. Return only failed poses for redraw.
- Next supply one board backdrop, one scene image and the recurring evidence prop for the Baron pilot. Match ink and paper, preserve space for the HUD, and test phone crops, reduced motion, light and dark. Keep Story's Lost Property distinct from the Ladder's Supply Closet.
- Maintain an asset request list keyed by character or scene ID, reference, path, size, current fallback, acceptance and priority. Check the real file paths and case on Pages. Provide missing-art fallback tests before replacing placeholders.
- Reconfirm the level-30 examiner expansion against current content and reserved IDs before drafting four new Personnel Files. Treat signatures, seasonal sets and Office Memos as later work. Keep Office Memos last under the existing backlog order.

## Milestone 4 — Release candidate

Start with a clean checkout on Node 22.12+ and the locked dependencies. Install the browser dependencies expected by the repository's probes. Use a disposable profile for every save test. Record browser versions, commit, seed, theme and viewport.

```sh
npm ci
npm run verify
npm run packs:check
npm run ladder:check
npm run story:check
npm run story:assets
npm run shell:check
node scripts/probes/route-smoke.mjs --shots ./review-shots
npm run audit:story -- --quick
```

Run the full Story audit before release and compare the no-art fallback. On an actual phone, test install, offline resume, interrupted update, portrait/landscape switching and stale cached bundles. Include Safari on iOS and Chrome on Android plus desktop keyboard use. Repeat in both themes with motion reduction. Test cloud sync and restore on authorized staging accounts, including two devices and a disconnected guest. Report skipped services honestly.

### Evidence Tommy should receive with every milestone

| Item | Required evidence |
|---|---|
| What changed | One sentence in player language, exact route, profile, before/after in both themes and affected files |
| Correctness | Reproduction before the fix, regression after, test totals and any skipped checks |
| Performance | Gzip values and changes, no new eager art on Home, real-phone load and input observations |
| Progress safety | Seed, save version, old-save compatibility, result and reward reconciliation, rollback instructions |
| Decision | Ready, blocked or needs Tommy's choice, with the smallest unresolved question and a recommendation |

**Ship when** a new player can finish and resume a fight, a returning player can trust the save, a Story player can complete and replay a chapter, and a narrow phone never hides a required choice. Keep the last known working build available. Roll back a failing deployment without wiping player storage. Record the production build identifier and repeat the critical guest path after any separately authorized release.
