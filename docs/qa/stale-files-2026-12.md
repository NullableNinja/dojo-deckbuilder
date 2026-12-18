# Stale files inventory, December 2026

Owner item 3 (old-files clean-up), first step: an inventory of `docs/` and the root Markdown files, with a call for each.
Nothing has been moved or deleted. The lead approves this list first; the moves then go in their own PR.

**Calls.** **keep**: current, or still the reference something cites. **archive**: finished or superseded but worth
keeping as history; move it to `docs/archive/` with its folder structure, and update every link to it. **delete**: a
duplicate or a scratch file whose content lives elsewhere.

**Out of scope (never touched):** `docs/owner-decisions.md`, `docs/decisions/*`, `docs/for-chatgpt/*`.

**Locked:** 11 files are read at runtime by code, tests or scripts (`readFileSync` / `new URL` in `app/`, `engine/`,
`scripts/`, `tests/`). They are **keep** whatever their age, because moving one breaks a build check or a test.

**Refs** = files in `app/ engine/ scripts/ tests/ src/` that mention the path (mostly comments citing it) / other
Markdown files that link to it. Archiving a file with refs means updating those references in the same PR.

Totals: 17100 keep, 32 archive, 0 delete in the table, plus the groups below
(52 lane briefs and 46 simulation files to archive, 5 production files to archive).

| File | Last change | Refs (code / docs) | Call | Reason |
|---|---|---|---|---|
| `AGENTS.md` | 2026-12-18 | 7 / 81 | **keep** | The instructions file every session reads. |
| `ART_REQUESTS.md` | 2026-12-18 | 0 / 2 | **keep** | Live art queue the lead maintains. |
| `CLAUDE.md` | 2026-12-18 | 0 / 4 | **keep** | Imports AGENTS.md for Claude Code. |
| `LICENSE-CONTENT.md` | 2026-12-13 | 0 / 1 | **keep** | Licence text. |
| `PUSH_LOG.md` | 2026-12-18 | 0 / 2 | **keep** | Live log of the December push; archive when the push closes. |
| `PUSH_PLAN.md` | 2026-12-18 | 0 / 1 | **keep** | Live plan of the December push; archive when the push closes. |
| `README.md` | 2026-12-13 | 23 / 72 | **keep** | The public front page; 23 code references. |
| `docs/BALANCE.md` | 2026-12-13 | 3 / 6 | **keep** | Read at runtime by code, tests or scripts: never move. |
| `docs/ENGINE-ARCHITECTURE.md` | 2026-12-13 | 0 / 1 | **keep** | Current engine overview (one engine, seeded RNG); no newer equivalent. |
| `docs/accounts-plan.md` | 2026-12-13 | 5 / 2 | **keep** | Still the reference for the account services; cited by 5 code files. |
| `docs/arena-card-proposals.md` | 2026-12-13 | 0 / 2 | **keep** | Describes experimental cards that are still switchable in game. |
| `docs/art/sprite-audit-2026-12.md` | 2026-12-18 | 7 / 2 | **keep** | Current (Dec 18) sprite audit; cited by code. |
| `docs/auto-battle-plan.md` | 2026-12-13 | 35 / 6 | **archive** | Built (Dec 11); docs/auto-play.md is the current single description. Cited by 35 code comments, so archiving means updating them. |
| `docs/auto-battle-reel-plan.md` | 2026-12-13 | 18 / 5 | **archive** | Built (Dec 11); superseded by docs/auto-play.md. 18 code comments cite it. |
| `docs/auto-play.md` | 2026-12-13 | 27 / 8 | **keep** | The one current description of the auto-play runtime. |
| `docs/backlog.md` | 2026-12-13 | 0 / 0 | **archive** | Owner backlog queued Dec 12; the push plan and decisions log now track this work. Nothing links to it. |
| `docs/boss-encounter-contract.md` | 2026-12-13 | 3 / 5 | **keep** | Still the boss encounter contract tests cite; revisit when Bosses V3 replaces it. |
| `docs/boss-encounter-v2.md` | 2026-12-13 | 14 / 3 | **keep** | Rules revision 2 is still what plays until Bosses V3 ships (docs/bosses-v3.md replaces it then). |
| `docs/bosses-v3.md` | 2026-12-18 | 13 / 2 | **keep** | Current design (Dec 18). |
| `docs/card-faces-plan.md` | 2026-12-13 | 22 / 1 | **keep** | Built, with build notes that still explain the card face code (22 code references). |
| `docs/card-forge-v5-plan.md` | 2026-12-13 | 5 / 0 | **archive** | Superseded by card-forge-v6-plan.md; nothing links to it. |
| `docs/card-forge-v6-plan.md` | 2026-12-13 | 6 / 2 | **keep** | Current Forge layout plan. |
| `docs/card-writing-guidelines.md` | 2026-12-13 | 2 / 8 | **keep** | Needed for the card-by-card rewrite after Phase 1. |
| `docs/cheats-proposal.md` | 2026-12-13 | 0 / 0 | **archive** | Proposal, not built, never linked; keep the idea in the archive in case the owner wants it. |
| `docs/cleanup/README.md` | 2026-12-13 | 0 / 51 | **keep** | Index of the Great Cleanup, linked from 51 docs; update it to point at the archived lanes. |
| `docs/cleanup/autoplay.md` | 2026-12-13 | 4 / 8 | **archive** | Study whose result is docs/auto-play.md. |
| `docs/cleanup/clean-code-plan.md` | 2026-12-13 | 2 / 17 | **keep** | Still the reference for the clean-code passes (17 docs link it). |
| `docs/cleanup/content-dropin-study.md` | 2026-12-13 | 1 / 2 | **archive** | Study; the result is docs/content/README.md and content:check. |
| `docs/cleanup/gameplay-notes.md` | 2026-12-13 | 1 / 50 | **keep** | Bug-hunt notes still linked from 50 docs; the push brief tells sessions to read them. |
| `docs/cleanup/job-board-case-study.md` | 2026-12-13 | 3 / 5 | **archive** | Case study for lanes 04, 24 and 34, all merged. |
| `docs/cleanup/pages-combo-ideas.md` | 2026-12-13 | 12 / 16 | **keep** | Source of the ten ideas; code comments cite it for their rationale. |
| `docs/cleanup/plan.md` | 2026-12-13 | 21 / 28 | **keep** | Master plan of the Great Cleanup; 21 code files cite it. |
| `docs/cleanup/story-ladder-overlap.md` | 2026-12-13 | 5 / 6 | **archive** | Study whose decision is in the decisions log; Story is being rebuilt. |
| `docs/code-map.md` | 2026-12-13 | 0 / 53 | **keep** | Current map of the code, linked from 53 docs. Needs a refresh pass (separate item). |
| `docs/collection-packs-plan.md` | 2026-12-13 | 16 / 1 | **keep** | Built; still explains the pack and shop code (16 code references). |
| `docs/combo-redesign-options.md` | 2026-12-13 | 2 / 4 | **archive** | Options paper; the chosen design is built (decision 43 and later). |
| `docs/content/README.md` | 2026-12-13 | 10 / 63 | **keep** | The content drop-in map, linked from 63 docs. |
| `docs/deck-shuffle.md` | 2026-12-13 | 10 / 2 | **keep** | Current description of the shuffle event, cited by code. |
| `docs/design/auto-pacing-case-study.md` | 2026-12-18 | 4 / 2 | **keep** | Current (Dec 18) study. |
| `docs/design/daily-bout-v2.md` | 2026-12-18 | 10 / 1 | **keep** | Current (Dec 18) design. |
| `docs/design/design-study-2026-12.md` | 2026-12-18 | 8 / 0 | **keep** | Current (Dec 18) mobile design study. |
| `docs/design/enhancements-and-consolidation.md` | 2026-12-18 | 1 / 1 | **keep** | Current (Dec 18) proposal. |
| `docs/design/fighter-ranks-study.md` | 2026-12-18 | 0 / 1 | **keep** | Current (Dec 18) study. |
| `docs/design/gold-stars-fighter-track.md` | 2026-12-18 | 8 / 2 | **keep** | Current design of the Personnel Track. |
| `docs/design/ko-comic-v2/audit.md` | 2026-12-13 | 4 / 1 | **archive** | Dec 12 audit of a shipped feature. |
| `docs/design/ladder-phone/measure.md` | 2026-12-13 | 0 / 1 | **archive** | LP-1 measurements; LP-1 is done (decisions 371, 397). |
| `docs/design/nav-shell/plan.md` | 2026-12-13 | 28 / 1 | **keep** | Built; 28 code files cite it for the shell design. |
| `docs/design/pages/design.md` | 2026-12-13 | 6 / 0 | **archive** | Proposal superseded by pages-plan.md, which was built. |
| `docs/design/pages/pages-plan.md` | 2026-12-13 | 20 / 2 | **keep** | Built; 20 code files cite it. |
| `docs/design/phone-hand/README.md` | 2026-12-13 | 0 / 0 | **archive** | Dec 12 prototypes; the phone hand shipped. |
| `docs/design/plain-english-features.md` | 2026-12-18 | 2 / 0 | **keep** | Read at runtime by code, tests or scripts: never move. |
| `docs/design/speed-tempo/findings.md` | 2026-12-13 | 0 / 0 | **archive** | Speed/Tempo study (Dec 12); its result is in the decisions log. |
| `docs/design/speed-tempo/options.md` | 2026-12-13 | 0 / 0 | **archive** | Same study. |
| `docs/design/speed-tempo/speed-4-fighters.md` | 2026-12-13 | 0 / 0 | **archive** | Follow-up of the same study. |
| `docs/durability-house-rule-plan.md` | 2026-12-13 | 6 / 1 | **keep** | Built; still the reference the engine durability comments cite. |
| `docs/field-commendations-proposal.md` | 2026-12-13 | 1 / 2 | **archive** | Proposal; replaced by the Personnel Track (b22424e6, docs/design/gold-stars-fighter-track.md). |
| `docs/game-modes-design.md` | 2026-12-13 | 1 / 0 | **archive** | Nov 23 design; modes.json and decision 421 define the current 13 modes. |
| `docs/gold-stars-sp.md` | 2026-12-13 | 4 / 2 | **keep** | Refinements are still live alongside the Personnel Track; cited by code. |
| `docs/handoff/2026-12-15-chatgpt/Dojo-Claude-Roadmap.md` | 2026-12-18 | 0 / 0 | **keep** | Handoff the push still reads; archive when the push closes. |
| `docs/handoff/2026-12-17-owner-push-brief.md` | 2026-12-18 | 0 / 2 | **keep** | The owner brief for this push; archive when the push closes. |
| `docs/ladder-balance.md` | 2026-12-13 | 6 / 4 | **keep** | Current balance reference, cited by code and the survey. |
| `docs/ladder-v2/contract.md` | 2026-12-13 | 7 / 0 | **keep** | Build contract still cited by 7 code files. |
| `docs/ladder-v2/measure.md` | 2026-12-13 | 0 / 2 | **archive** | Its own banner says the numbers are superseded (Dec 12). |
| `docs/ladder-v2/plan.md` | 2026-12-13 | 0 / 3 | **archive** | The recommendation that became contract.md; nothing in code cites it. |
| `docs/live-duels-plan.md` | 2026-12-13 | 0 / 2 | **keep** | Online play is still planned (one-engine plan, phase 3). |
| `docs/offline-play.md` | 2026-12-13 | 3 / 1 | **keep** | Describes the shipped offline rewards. |
| `docs/one-engine-plan.md` | 2026-12-13 | 0 / 8 | **keep** | The architecture direction AGENTS.md points to. |
| `docs/overhaul-v2/README.md` | 2026-12-13 | 3 / 0 | **keep** | Asset contract for the overhaul files code still reads. |
| `docs/packs-and-progression-plan.md` | 2026-12-13 | 4 / 0 | **archive** | Nov 27 plan; docs/progression.md is the current description. |
| `docs/paper-fu-card-motion-plan.md` | 2026-12-13 | 3 / 0 | **keep** | Still describes the card motion code. |
| `docs/perf/battle-baseline-2026-12.md` | 2026-12-18 | 4 / 0 | **keep** | Current (Dec 18) baseline. |
| `docs/performance-audit.md` | 2026-12-13 | 18 / 2 | **keep** | Load-split reference; 18 code files and the route-smoke probe cite it. |
| `docs/phone-mat.md` | 2026-12-13 | 1 / 1 | **keep** | Current phone mat description. |
| `docs/platform-plan.md` | 2026-12-13 | 8 / 5 | **keep** | Save adapter design save-store.ts cites (section 2.1). |
| `docs/printing-2.5-rules-candidates.md` | 2026-12-13 | 0 / 3 | **keep** | Open owner candidates; nothing decided yet. |
| `docs/production/starter-experiment/README.md` | 2026-12-13 | 0 / 0 | **archive** | Physical-card files for a finished starter experiment; nothing links to them. |
| `docs/progression.md` | 2026-12-18 | 10 / 5 | **keep** | Current progression description. |
| `docs/proposals/progression-plan.md` | 2026-12-13 | 19 / 2 | **keep** | Approved plan whose milestones (M3, M6) code still cites; 19 code references. |
| `docs/push/survey-2026-12-18.md` | 2026-12-18 | 0 / 1 | **keep** | Survey the push lanes start from; archive when the push closes. |
| `docs/qa/accessibility-2026-12.md` | 2026-12-18 | 7 / 3 | **keep** | Current audit. |
| `docs/qa/bug-hunt-2026-12.md` | 2026-12-18 | 1 / 3 | **keep** | Current bug hunt. |
| `docs/qa/improve-pass-1.md` | 2026-12-18 | 0 / 0 | **keep** | Current improvement pass. |
| `docs/qa/missing-functionality-2026-12.md` | 2026-12-18 | 1 / 2 | **keep** | Current inventory. |
| `docs/repo-map.md` | 2026-12-13 | 0 / 2 | **keep** | Top-level folders and where new material goes; code-map.md covers code only, so this is not a duplicate. |
| `docs/repo-move.md` | 2026-12-13 | 0 / 2 | **archive** | One-time move to NullableNinja/dojo-deckbuilder, done. |
| `docs/roadmap.md` | 2026-12-13 | 0 / 6 | **archive** | Owner game plan of Dec 7; superseded by the push plan and brief. Linked from 6 docs, so update those links. |
| `docs/second-printing-backlog.md` | 2026-12-13 | 1 / 5 | **keep** | Still open (its status says so). |
| `docs/second-printing-bosses-plan.md` | 2026-12-13 | 15 / 4 | **keep** | Built in stages and still cited by 15 code files; revisit when Bosses V3 ships. |
| `docs/second-printing-cutover-plan.md` | 2026-12-13 | 7 / 3 | **archive** | Its own status: every milestone built (Dec 12). 7 code comments cite it; update them. |
| `docs/second-printing-plan.md` | 2026-12-13 | 5 / 3 | **archive** | Pre-cut-over plan; the cut-over is done. 5 code comments cite it; update them. |
| `docs/second-printing-waves.md` | 2026-12-13 | 0 / 1 | **archive** | How each wiring wave worked; the waves are done. |
| `docs/security/review-2026-12.md` | 2026-12-18 | 1 / 1 | **keep** | Current security review. |
| `docs/spotlight-tutorial-plan.md` | 2026-12-13 | 15 / 2 | **keep** | Built; still explains the tour code (15 code references). |
| `docs/status-effects-display.md` | 2026-12-13 | 3 / 1 | **keep** | Design brief the status chips still follow. |
| `docs/status-effects-rules.md` | 2026-12-13 | 0 / 2 | **keep** | Draft rules for the Test Arena, still live. |
| `docs/story-mode-asset-requests.md` | 2026-12-18 | 4 / 10 | **keep** | Read at runtime by code, tests or scripts: never move. |
| `docs/story-mode-build-plan.md` | 2026-12-13 | 2 / 2 | **archive** | Story Mode v1 build plan; v1 is retired and Story is being rebuilt. |
| `docs/story-mode-roguelike.md` | 2026-12-13 | 0 / 2 | **archive** | Owner direction of Dec 6, absorbed into the v2 framework and the rebuild. |
| `docs/story-mode-v2-changes.json` | 2026-12-13 | 2 / 3 | **keep** | Read at runtime by code, tests or scripts: never move. |
| `docs/story-mode-v2-changes.md` | 2026-12-13 | 1 / 4 | **keep** | Read at runtime by code, tests or scripts: never move. |
| `docs/story-mode-v2-framework.md` | 2026-12-13 | 1 / 5 | **keep** | Read at runtime by code, tests or scripts: never move. |
| `docs/story-mode-v2-performance.md` | 2026-12-13 | 2 / 4 | **keep** | Read at runtime by code, tests or scripts: never move. |
| `docs/story-mode-v2-plan.md` | 2026-12-13 | 1 / 2 | **archive** | Its own banner says the v2 framework supersedes it. |
| `docs/story-mode-v2-scorecard.md` | 2026-12-13 | 1 / 3 | **keep** | Read at runtime by code, tests or scripts: never move. |
| `docs/story/BIBLE.md` | 2026-12-18 | 0 / 5 | **keep** | Story canon. |
| `docs/story/campaign-briefs.json` | 2026-12-13 | 1 / 2 | **keep** | Read at runtime by code, tests or scripts: never move. |
| `docs/story/campaign-writing-guide.md` | 2026-12-13 | 0 / 4 | **keep** | Writing guide the Story lane uses. |
| `docs/story/canon-log.md` | 2026-12-18 | 0 / 0 | **keep** | Running canon record. |
| `docs/story/events.json` | 2026-12-13 | 3 / 4 | **keep** | Read at runtime by code, tests or scripts: never move. |
| `docs/story/rebuild-2026-12.md` | 2026-12-18 | 6 / 25 | **keep** | Current Story design. |
| `docs/story/story-mode.md` | 2026-12-13 | 1 / 3 | **keep** | Current Story proposal (round 7). |
| `docs/story/story-package-guide.md` | 2026-12-18 | 2 / 7 | **keep** | Current package format guide. |
| `docs/supabase-setup.md` | 2026-12-18 | 18 / 7 | **keep** | Read at runtime by code, tests or scripts: never move. |
| `docs/testing.md` | 2026-12-13 | 3 / 1 | **keep** | Current testing guide. |
| `docs/universe/INDEX.md` | 2026-12-13 | 0 / 0 | **keep** | Reference copy of the universe package; say so and keep until the owner folds it into the Bible. |
| `docs/universe/Project_Assignment_Prompts.md` | 2026-12-13 | 0 / 0 | **archive** | Assignment prompts for the universe package; the work is done. |
| `docs/universe/World_Backstory.md` | 2026-12-13 | 0 / 0 | **keep** | Proposal still under owner review. |
| `docs/universe/canon.json` | 2026-12-13 | 0 / 2 | **keep** | Canon register. |
| `docs/universe/expansion.json` | 2026-12-13 | 0 / 0 | **keep** | Universe expansion data (reference copy). |
| `docs/universe/expansion.schema.json` | 2026-12-13 | 0 / 0 | **keep** | Schema for expansion.json. |
| `docs/universe/source-briefing.txt` | 2026-12-13 | 0 / 0 | **keep** | Source briefing the universe package came from. |

## Groups

- **Great Cleanup lane briefs, 52 files (`docs/cleanup/lanes/*`, including `README.md`, `merge-desk.md` and
  `schedule.md`): archive.** Every lane's PR is merged (checked on GitHub, including lanes 37, 44, 46 and 48, which the decisions log does not name), so the briefs are history. Code cites
  3 of them (`lane-07.md`, `lane-08.md`, `lane-22.md`); update those comments when moving.
  `docs/cleanup/README.md` stays and points to the archive.
- **Speed/Tempo simulation, 46 files (`docs/design/speed-tempo/sim/**` and `explainer.html`): archive.** One-off
  scripts and JSON outputs for the Dec 12 Speed study; nothing runs or links to them.
- **Story Act I archive, 21 files (`docs/story/archive/act-one/*`): keep.** Already an archive, kept by the Story
  lane on purpose.
- **ChatGPT handoff tables, 3 files (`docs/handoff/2026-12-15-chatgpt/*.csv`): keep** until the push closes, then
  archive with the roadmap beside them.
- **Starter experiment production files, 5 files (`docs/production/starter-experiment/*` besides the README):
  archive** with the README.

## After approval

1. One PR moves every **archive** file to `docs/archive/` (same relative path) and updates every reference the Refs
   column counts. `npm test`, `npm run build` and `npm run content:check` must stay green, and a link check must find
   no dangling `docs/` path.
2. Nothing is marked **delete**: every candidate either holds history or is still cited.
3. When the push closes: archive `PUSH_LOG.md`, `PUSH_PLAN.md`, `docs/push/` and `docs/handoff/`.
