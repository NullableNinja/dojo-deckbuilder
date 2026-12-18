# Decisions: improvement process, pass 2 (December 2026)

Same columns as docs/owner-decisions.md; the lead folds these rows into the main log.

| # | Topic | Decision | Who | Status |
|---|---|---|---|---|
| IP2-E2 | The result's Incident Report folder tab (W1-09) | The tab's height is one component token (`--mr-folder-tab-h`, 24px) used for the tab's offset and height and for the room both the folder and the headline takeaway reserve above themselves, so the tab can no longer overlap the sentence. match-result.css keeps its components in one layer block. Geometry only; no colour changes. | Claude (L15 improve, pass 2) | Done in improve/p2-result-folder-tab |
