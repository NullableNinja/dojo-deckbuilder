# Decisions: improvement process, pass 2 (December 2026)

Same columns as docs/owner-decisions.md; the lead folds these rows into the main log.

| # | Topic | Decision | Who | Status |
|---|---|---|---|---|
| IP2-D1 | W1-23 items 4–5 | The dimmed hand-card veil and eager art: next pass. | Claude (L15 improve, pass 2) | Proposed |
| IP2-D2 | HP colour | The `--pf-health-*` tiers everywhere: the phone (already), the table and tablet HUD, and the result's HP bar, keyed on the same `healthTier` breakpoints. Health green is a safety semantic under AGENTS.md's green rule. Statuses keep their decoration layers and no longer repaint the fill; Guarded adds a `--pf-guard` outline (the one new guard use). The tier fill keeps `!important`: mat.css is unlayered and paints every HUD bar, so a layered rule only wins that way. | Claude (L15 improve, pass 2) | Accepted by the lead |
| IP2-E9 | Disabled buttons, the review meter, Tag Team and the Leaving line (W1-23) | One disabled rule in `@layer utilities` for `.button` and `.bout-fight` (dashed paper, muted ink, no opacity wash), replacing the global opacity rule and the local copies in card-forge.css, incident-report.css and fundamentals.css. The Quarterly Review's `<progress>` is drawn as a paper track with a brass fill. Tag Team's detail modal uses the default accent (the mode-ID branch and the dead `accent-green` are gone). The scene reveal's "Leaving" line is `--pf-on-ink` at 75%. The review meter's milestone ticks were not built (follow-up). | Claude (L15 improve, pass 2) | Done in improve/p2-state-tokens |
