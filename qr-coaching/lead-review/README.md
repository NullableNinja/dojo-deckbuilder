# #370 after lead review (lane L15)

Three builds, all served from built sites (ports 4301–4303), seeded 20261218, clock frozen 2026-12-14T15:00:00Z,
reduced motion, Level 30 save, six sizes, light and dark:
- **main**: origin/main d2c7b87a;
- **head**: the PR before these fixes (e238e9ff) merged with that same main;
- **fix**: the PR with these fixes merged with that same main (bd2d9607 + the test-only commit 87ef47c6).

| Folder | What | Result |
| --- | --- | --- |
| `verdict/` | Fundamentals exam and Classic Story chapter verdicts on the result screen (`probe/verdict-box-probe.mjs`, launches in `probe/`). `computed.txt` lists each verdict's computed box. | main: box (padding 12px 14px, 4px brass edge, paper). head: box lost (8px 12px, 3px, transparent), 24 of 24 differ (`diff-main-to-head/`). fix: box restored. 22 of 24 match main pixel for pixel; the other two (landscape, light) match a second main run (`main-rerun/`) pixel for pixel. Main's own two runs differ there by a scroll offset, so that's probe variance, not the fix. |
| `v3-meter/` | The week's meter on the V3 table (52/65/95/100/130), reached through a paused attempt marked as dealt on Boss rules 3 (`probe/qr-v3-meter.mjs`). | head: 95 and 100 print over each other on phones (smallest same-row gap −7.2px at 360). fix: 100 hangs on a second row; smallest gap 10.2px at 360, 13.2 at 390, 15.4 at 412, 12.7 landscape. |
| `probe/`, `pause/` | The coaching break (round 3; last call) and the full-page review. | Only the portrait phones (360, 390, 412) differ: a smaller fight picture, and Take over beside its words. Landscape, tablet, desktop and the filed page are identical. |
| `page/` | `npm run shots -- --routes review --save both --full-page`. | 24 of 24 identical to head. Only fix is kept here. |

`probe/call-fit.mjs` measures where Take over and its words end against the pop-up at the first break.
