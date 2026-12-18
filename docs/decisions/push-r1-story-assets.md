# Decisions: push/r1-story-assets (PR #77)

Folded into docs/owner-decisions.md by the lead at the end of the Dec 17 push.

| ID | Decision | Why |
| --- | --- | --- |
| R1-3 | Test integrity: the Story sprite inventory regenerated | Push lane R1. `npm run story:assets` failed because Boss V2 (commit 3833807) added four fighter folders with a portrait and no sprites (deputy-return-address, the-backlog-registrar, the-cabinet-s-acting-lock, the-stamp-custodian). Only the generated block in docs/story-mode-asset-requests.md was rewritten (`--write`): the "none" row goes from 19 to 23 folders; nothing else in the doc moved. A second `--check` is clean, and a temporary extra fighter folder makes it fail again. | Claude (push lane R1) | Done |
