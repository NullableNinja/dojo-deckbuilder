# Decisions: push/r1-learn-current (PR #76)

Folded into docs/owner-decisions.md by the lead at the end of the Dec 17 push.

| ID | Decision | Why |
| --- | --- | --- |
| R1-2 | Test integrity: the shell check expects Learn as the hub's own page and "inside" on The Fundamentals | Push lane R1. scripts/check/shell-check.mjs expected aria-current="page" on the Learn tab at #fundamentals (8 failures: 320/390/820/1440, light and dark), but app/shell/site-navigation.ts barCurrent (and tests/shell/hidden-modes.test.mjs) make The Fundamentals a child of Learn, so the tab is "true" there; the app is right and the check was stale. The check now visits #learn ("page") and #fundamentals ("true"), and fails on its own line when more than one bar tab is current. App code unchanged, so the screen-reader distinction (current page on the hub, current inside it) stays. | Claude (push lane R1) | Done |
