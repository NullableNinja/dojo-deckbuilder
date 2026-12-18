# PUSH_PLAN: the December 2026 push

**Lead:** Claude (session `019NhYc42T6Sp5UVdyocPfLK`). The lead merges every PR. Each lane is one cloud session working on one branch, and opens one or more focused PRs.

**Sources:**
- `docs/handoff/2026-12-17-owner-push-brief.md`: the owner's brief. It wins over ChatGPT's wherever they conflict.
- `docs/handoff/2026-12-15-chatgpt/`: ChatGPT's roadmap and CSVs.
- `docs/push/survey-2026-12-18.md`: the survey of decisions against the code, PR triage and baseline.

**Log:** `PUSH_LOG.md`, one line per merge, decision or blocker.

**Definition of done (every lane):**
- tests, slow tests and the build (typecheck and bundle budgets) pass;
- `npm run health` and the lane's own checks pass;
- new behaviour has tests;
- UI changes carry Playwright shots at 360×800, 390×844, 412×915, a landscape phone, a tablet and a desktop, in both themes;
- the PR body states what changed, why, the numbers, and anything not verified.

No budget is raised and no test is weakened to get a pass.

## Phase 0: urgent security and getting green

| Item | Branch / PR | Status |
|---|---|---|
| Node 24 pin + refusing affected Node 26 releases | `push/node-24-pin`, #69 | **Merged.** CI verified on Node 24.24.0 |
| Supabase Migration 5/5b (function lockdown, blocked discriminators, folded names, unique folded handle) | applied live; record in `push/supabase-migration-5`, #70 | **Merged** |
| Main build | — | Main CI was already green at 0cf12438. The Dec 15 red was a single commit, 944f127, fixed by the next one |
| Health baseline re-recorded (main failed `npm run health` itself) | `push/health-rebaseline`, #72 | Open |
| Merge #62 (owner's Dec 13 decisions) | rescued by the Auto+economy lane | In progress |
| Close or finish the usage-limited sessions | lead | Done: 10 old sessions archived, their work carried into the lanes below; #66 closed (superseded by Bosses V3) |

## Lanes

Merge order runs top to bottom where lanes share files. "Owns" lists the files no other lane edits.

| # | Lane | Session | Owns | Depends on | First PR |
|---|---|---|---|---|---|
| L1 | Test integrity (ChatGPT R1) + shared screenshot harness | `019NhYc4vPErHASjCajTS99Z` | `scripts/probes`, `scripts/check/shell-check.mjs`, `scripts/story/audit-story.mjs` | — | Route smoke, Learn `aria-current`, a Story audit that can fail, asset inventory, `scripts/probes/shots.mjs` |
| L2 | Speed + budgets (rescues #67, #65) | `019NhYc7YD5dSVNEqWuhVFuW` | bundle config, `scripts/measure` | — | #67 → #65, then real headroom and the 29 over-length pages |
| L3 | Auto rewards + economy (rescues #62) | `019NhYc6GfuNNPfWGEMtTdNA` | `engine/economy`, `content/packs.json` earnRules, `app/today/job-*`, Hiring Round pay, Office Pool, Lost & Found | L4 doc for the target numbers | #62 → Auto reversal → economy |
| L4 | Auto pacing case study + Gold Stars | `019NhYc6tuW86qLieUUAiTFr` | `docs/design/auto-pacing*`, Gold Stars / fighter track | — | Study doc → Gold Stars build |
| L5 | Daily Bout redesign | `019NhYc7Xa92MAUx9XswGLHi` | `app/today/daily-*`, Card of the Day | — | Design doc → build |
| L6 | Corporate Ladder dice | `019NhYc5EQDQ3Mdg1WpHwues` | `content/ladder-dice.json`, Ladder dice UI | — | `ladder/dice-v3` |
| L7 | Screens, names, desktop + plain-English explainers | `019NhYc7Sexr1QXxrvSAmYm9` | `app/shell` shell/sidebar, `routing.ts`, Welcome chapter, away saves | — | `#case-files` route, Welcome headings, desktop sheet/sidebar, explainers doc |
| L8 | Story Mode rebuild ("The Casebook") | `019NhYc7Es3p9CTmVrGJfV9p` | `app/story`, `engine/story`, `content/story` | — | #71 design doc → S1 first hour |
| L9 | Bosses V3 + Boss Blitz cards | `019NhYc4A4jMp9KD5xGNuUDM` | `engine/bosses`, `content/bosses`, Case Files, Quarterly Review, "Boss Blitz" naming | — | Design doc → build |
| L10 | Sprite audit + wiring | `019NhYc6CgYyWJNZ9xLU8CVD` | sprite loaders, pose maps | — | Audit doc → wiring → art list |
| L11 | Mobile UI/UX (ChatGPT U1/U2 + phone audit) | `019NhYc6Tazb4RHRL95VGRy9` | per-screen layout CSS | L1 harness | U1 action groups |
| L12 | Security review (Phase 4) + Internal Audit | `019NhYc8FneGeLYGXmtwfd19` | `docs/security`, CSP/headers, deps, #64 | — | deps/secrets → hardening → #64 → Internal Audit |
| L13 | Bug hunt | `019NhYc6jWhYg39Yab25AEbL` | `docs/qa/bug-hunt*` | — | Fixes grouped by area |
| L14 | Clean code + CLAUDE.md checklist | `019NhYc4A5Dut4s2esVjUJ3x` | unowned areas only until the rebuilds land | #72 | CLAUDE.md + checklist |
| L15 | Missing functionality + consolidation proposals | `019NhYc8Zity8uXZFWte4rwK` | `docs/qa/missing*`, `docs/design/enhancements*` | — | Inventory + proposal doc |
| L16 | Accessibility | `019NhYc8Nfsh2wbzrwzjvvSd` | `docs/qa/accessibility*`, axe probe | L1 harness | Audit + fixes |

## After the rebuild lanes merge

- **Design study (owner's request):** every screen at phone, tablet and desktop in both themes, critiqued against the Paper-Fu system, then a ranked fix wave.
- **Clean-code final sweep** over the rebuilt areas.
- **Claude Security scan, then a production week (owner, Dec 18):** tabled to the very end. Run the full-repo scan on a fresh week's quota, then spend that week reviewing and repairing for production. Lane 12 keeps doing manual hardening until then.
- **ChatGPT G2/G3** (card errata and balance), once behaviour is stable; errata needs the owner's rules approval.
- **The final summary to the owner:**
  - what merged;
  - old vs new Auto, contract-fee and Gold Stars numbers;
  - every decision;
  - the plain-English feature explanations;
  - the owner's manual checklist;
  - the art list counts.

## Shared files and the lead's own outputs

- `docs/owner-decisions.md`: the lead only. Lanes write `docs/decisions/<lane>.md` (rule from Dec 18, after every merge conflicted on the shared log); the lead folds them in at the end.
- `ART_REQUESTS.md` and `docs/for-chatgpt/ACTIVE-REQUESTS.md`: the lead writes these from each PR's "For ChatGPT" section.
- `PUSH_LOG.md`: the lead.
