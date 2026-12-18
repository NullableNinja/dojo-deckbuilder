# Decisions: test integrity, health in CI (push lane R1)

Folded into docs/owner-decisions.md by the lead at the end of the Dec 17 push. The lane's other rows are in docs/decisions/test-integrity.md and push-r1-*.md.

| ID | Decision | Why |
| --- | --- | --- |
| R1-6 | CI fails on a code-health rise: `npm run verify` runs `npm run health` | Push lane R1, at the lead's ask after #72 re-recorded the baseline. Health had drifted from 229 to 242 silent catches on main (and more) without CI noticing, because only local runs checked it. It runs second in verify (after the Node check, before generation) because it is a few seconds and fails fastest. tests/build/verify-health.test.mjs pins that verify includes it and that `health` checks without re-recording. AGENTS.md (Verification) says so. | Claude (push lane R1) | Done |
