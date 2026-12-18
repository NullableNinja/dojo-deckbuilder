# Decisions: improvement process, pass 1 (December 2026)

Same columns as docs/owner-decisions.md; the lead folds these rows into the main log.

| # | Topic | Decision | Who | Status |
| --- | --- | --- | --- | --- |
| IP1-C1 | Scene change reveal | A mid-match Location change is labelled "Scene change · Round N" with "Leaving ~~old scene~~": whether it is the opening is decided by whether a previous scene existed, not by whether its name was found, and the departed scene's name is read from the session's catalog (it has already left the table). If a name is ever missing the reveal still says "Scene change" and drops the Leaving line (sceneChangeOf in app/mat/session-card-name.ts). The re-reveal after a mid-match reload, labelled "Opening scene · Round N", is unchanged and a follow-up. | Claude (L15 improve, pass 1) | Done |
