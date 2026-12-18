# PUSH_LOG

One line per merged PR, decision or blocker (UTC, December 2026).

- 12-18 01:05 Opened #69 (Node 24 pin). Nothing in the project ran on Node 26: CI used 22.12.0 and hosting is static GitHub Pages. Only `engines` allowed 26.x.
- 12-18 01:10 DECISION: apply Supabase changes directly (owner, Dec 18). Migration 5 applied live: function lockdown, blocked discriminators, folded names.
- 12-18 01:14 Migration 5b applied live: unique folded-handle index, after Codex found a race on #70.
- 12-18 01:18 Started lanes L8 Story, L9 Bosses V3, L10 Sprites, L4 Auto pacing + Gold Stars, L12 Security, L1 Test integrity, L11 Mobile UI.
- 12-18 01:20 Closed #66 (Boss V2 on by default) as superseded by Bosses V3 (owner: don't ship V2 as is).
- 12-18 01:21 MERGED #69: verify green on Node 24.24.0.
- 12-18 01:30 MERGED #70: Migration 5/5b record.
- 12-18 01:38 Story design doc PR #71 ("The Casebook": 44 hand-made boards instead of 168; canon kept). DECISION: approved direction B.
- 12-18 01:40 BLOCKER found: `npm run health` failed on main itself after the Dec 14-15 direct commits. Opened #72 to re-record the baseline. The clean-code lane drives the numbers down.
- 12-18 01:41 Started lanes L3 Auto+economy (rescues #62), L5 Daily Bout, L6 Ladder dice, L7 Screens/names/desktop/explainers, L2 Speed (rescues #67, #65), L13 Bugs, L14 Clean code, L15 Missing functionality + consolidation, L16 Accessibility.
- 12-18 01:44 Archived the 10 usage-limited Dec 13 sessions. Their pushed branches and PRs are kept and carried by the new lanes. Their unpushed WIP is lost; it was early work since superseded by the new lanes.

## Dec 18, about 02:00–02:10 UTC

**Merged**
- #72: code-health re-baseline. `npm run health` passes on main at fc7d5748.
- #73: plan and log.

**Decisions log conflicts**
- #74–#79 all conflicted on `docs/owner-decisions.md`.
- The lead merged main into each PR and moved each PR's rows to `docs/decisions/<branch>.md`.
- New rule for every lane: write decisions to `docs/decisions/<lane>.md`, not the shared log.

**Owner answers**
- The curve cap was delegated to the lead. Decided: no level costs more than 1,800 Merit. Typical play to Level 30 drops from about 101 hours to about 52. Built with Target B (the Auto pacing study).
- The Claude Security scan is tabled to the very end, to run on a fresh week's quota, followed by a production review-and-repair week.

**Bosses V3 answers (lead's call, delegated by the owner)**
- Trophies: a plain copy on first defeat, plus a foil upgrade the first time you beat the boss at Master.
- Leasehold and Misdemeanor stay out of the rotation, with a "returning bosses" note.
- Raid boards: a half-page proposal, no build.
