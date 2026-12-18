# Speed and budgets lane: decisions (December 2026 push, owner's Phase 3)

Same columns as docs/owner-decisions.md; the lead folds these rows into that log.

| # | Topic | Decision | Who | Status |
| --- | --- | --- | --- | --- |
| S1 | Headroom target | Every bundle budget keeps at least 10% headroom (Shell at most 225 KB of 250; Story board at most 216 KB of 240). The budgets themselves are unchanged: tightening them now would fail other lanes' open PRs mid-push. | Claude (speed lane) | Done |
| S2 | `$comment` in bundled JSON | The build drops string `$comment` notes from every bundled project JSON file (scripts/lib/json-comments.mjs). No screen reads them; a `$comment` holding data (a schema property) is kept. Node and tests read the files unchanged. | Claude (speed lane) | Done |
| S3 | Story card words load after the board | Rules text and flavour move to `virtual:saga-card-text`, imported as soon as the board's asset module runs. Reason: two thirds of the board's card index, read only when a card is shown in full. A card shows its face without its words for the moment before they land. | Claude (speed lane) | Done |
| S4 | Job Board postings slice | Home counts the Job Board from a generated postings slice (id, tier, client, requires) run through the same rotation as the page, instead of the full board file and its briefs. Drop-in contracts stay live (still read at build time, no generate step). Reason: the briefs were 5 KB of Home's first paint that only the Job Board page shows. | Claude (speed lane) | Done |
| S5 | Phone budget probe on hidden tab bars | When a route's tab bar is hidden at phone width (the Field Manual's folder select), the probe chooses the tab in the page's picker. Reason: #manual was never measured (click timeout on invisible tabs). | Claude (speed lane) | Done |
