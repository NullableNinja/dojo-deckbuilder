# Decisions: security review lane, web-app hardening (December 2026)

Same columns as `docs/owner-decisions.md`; the lead folds these rows into the main log. Security details stay generic.

| # | Topic | Decision | Who | Status |
|---|---|---|---|---|
| SR-5 | Client-side spacing of community writes | At most one ghost every 30 s (the database's own rate), one pack-pull filing and one Rivalry filing every 2 s per device; a write that never left the device (sign-in off, signed out) does not count. Reason: a stuck loop or double tap sends nothing the database would refuse anyway. | Claude (security lane) | Done |
| SR-6 | Card Forge share-code length | Short codes past the 200-character link budget and full codes past 20,000 characters are refused unread. Reason: real codes are far shorter; a pasted blob should not be parsed. | Claude (security lane) | Done |
| SR-7 | Error text shown to players | The app's own error sentences still show; the browser's technical errors (parse, type, range, DOM exceptions) show the screen's fixed fallback sentence instead. Reason: technical text helps nobody and can leak internals. | Claude (security lane) | Done |
| SR-8 | CSP additions | `script-src-attr 'none'` and `upgrade-insecure-requests`. Reason: React writes no inline handlers, and every allowed host is HTTPS already; both work in a meta tag. | Claude (security lane) | Done |
| SR-9 | Transfer-code QR drawing | React draws the QR from the module grid as one SVG path, black on white in both themes (a QR must stay scannable). Reason: the app no longer injects library markup anywhere. | Claude (security lane) | Done |
| SR-10 | Desktop permissions | The packaged game gets clipboard write, notifications and full screen only; new windows are refused (https links open in the browser) and navigation stays on the packaged page. Reason: the game uses nothing else. | Claude (security lane) | Done |
