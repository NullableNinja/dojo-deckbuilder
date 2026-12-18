# Decisions: test integrity, Card Inspector build guard (push lane R1)

Folded into docs/owner-decisions.md by the lead at the end of the Dec 17 push.

| ID | Decision | Why |
| --- | --- | --- |
| R1-8 | The build's Card Inspector guard checks every chunk that loads it, and fails when it finds none | Found by the lane's can't-fail audit. scripts/check/verify-card-inspector-bundle.mjs (run by `npm run build`) read only `play-setup-*.js`; the Card Inspector now loads from match-table, printing-page (lazy) and pack-card-dossier (static import), so it took its "no export bridge is required" branch and exited 0 with nothing checked. A build whose card-inspector chunk lost its CardInspector export (the React #306 crash it guards against) passed. It now scans every dist/assets/*.js, checks each lazy loader and static named import against its target's exports, fails on a chunk that names CardInspector in a shape it can't read, and fails when no loader exists at all. tests/build/card-inspector-bundle.test.mjs covers each path. | Claude (push lane R1) | Done |
