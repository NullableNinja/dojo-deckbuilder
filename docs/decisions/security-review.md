# Decisions: security review lane (December 2026)

Same columns as `docs/owner-decisions.md`; the lead folds these rows into the main log. Security details stay generic.

| # | Topic | Decision | Who | Status |
|---|---|---|---|---|
| SR-1 | Dev dependencies with known advisories | Update vite to 8.4.4 (exact pin, as before) and electron to ^44.13.2, and let `npm audit fix` move the transitive dev packages. Production dependencies had no advisories. Reason: every advisory was in build or desktop tooling, and the fixed releases are minor or patch bumps. | Claude (security lane) | Done |
| SR-2 | Unused packages | None removed: all seven packages are imported (qrcode-generator, react, react-dom, vite, @vitejs/plugin-react, electron, @electron/packager), and a grep plus a build confirms it. Reason: nothing to remove. | Claude (security lane) | Done |
| SR-3 | Secret scanning method | Pattern grep over the full history of every branch (unshallowed), plus the built `dist/`. A gitleaks binary could not be fetched in this environment. Reason: it is the fallback the lane brief allows, and it found only placeholders. | Claude (security lane) | Done |
| SR-4 | Claude Security plugin scan | Not run from this lane: the scan needs the owner to accept its time and token cost in their own words, and this lane runs unattended. A manual review covered the same ground (docs/security/review-2026-12.md). Reason: the plugin will not start without that acknowledgment. | Claude (security lane) | Open: owner can run `/claude-security` later |
