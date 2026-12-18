# Decisions: push/store-polish (installable-app polish that needs no owner decision)

From docs/design/monetisation-readiness-2026-12.md §4, as the lead scoped it: the store listing itself (Google Play, the
App Store, their screenshot sizes and copy) waits for the owner. For the lead to fold into docs/owner-decisions.md.

| ID | Decision | Why |
|---|---|---|
| SP-PWA-1 | iOS launch screens are generated, never hand-made: `scripts/build/make-splash.mjs` renders the canvas token (`--pf-canvas`, light and dark, read from app/ui/globals.css) with the Paper-Fu mark (public/favicon.svg) for 15 iPhone and iPad classes, reduces each to a 64-colour palette, and rewrites the marked `apple-touch-startup-image` block in index.html. 30 PNGs, 400 KB in all. | A token or mark change is one rerun; the screens match the app's first paint in both themes instead of a white flash. |
| SP-PWA-2 | The web manifest's `screenshots` come from the shared shot rig (`scripts/build/make-store-screenshots.mjs`: seeded, frozen clock, a Level 30 save) at a real phone's size, 1170 x 2532 (390 x 844 at 3x), light and dark: Home, the Card Library, the Corporate Ladder. WebP, about 800 KB for six. `narrow` only. | Chrome's richer install sheet shows them; the rig's determinism keeps a rerun honest. Store-listing screenshots are a separate, owner-level set. |
| SP-PWA-3 | Neither folder (public/splash/, public/screenshots/) is precached: the service worker takes only the build's bundle. A test checks every listed file exists at its declared size. | Install-time images must not grow the offline download. |
| SP-PWA-4 | The 1024 px store icon is a ChatGPT request (AR-ART-7), not generated here. | The lead's call: a store icon is art, not a token render. |
| SP-PWA-5 | Known limit: an iOS launch screen follows the phone's colour scheme (`prefers-color-scheme`), not the in-app theme toggle. A player who picks dark in Settings on a light-mode phone sees the light launch screen, then the dark app. | iOS picks the startup image from the link's media query before any page script runs, so the app's own theme choice can't reach it. Not fixable with startup images. |
