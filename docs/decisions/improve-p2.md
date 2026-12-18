# Decisions: improvement process, pass 2 (December 2026)

Same columns as docs/owner-decisions.md; the lead folds these rows into the main log.

| # | Topic | Decision | Who | Status |
|---|---|---|---|---|
| IP2-E6 | A page that failed offline recovers by itself (P2-08) | A lazy page whose file failed to load is never cached as failed: each attempt has its own version (app/shell/retryable-import.ts) and its own React.lazy. The failure notice retries in place on "Try again" and by itself on the window's `online` event; a page left after a failure loads afresh next time it opens. The stale-build path (reload once, then the new-version memo) is unchanged. Copy: offline "This page needs the network the first time. It will open by itself when you're back online."; online "The connection dropped while loading." | Claude (L15 improve, pass 2) | Done in improve/p2-offline-retry |
