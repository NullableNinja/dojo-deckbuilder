# W2-24 night ink-blue: shots (branch improve/w2-24-night-ink)

Harness: `scripts/probes/shots.mjs --routes home,search,settings,#today/daily,#today/review,#campaigns/story,#story,#ladder,collection,learn,fundamentals,play --save both --full-page`, seed and clock at their defaults, before = origin/main 9886f2a0, after = 1bcbb0eb (the W2-24 commit on that main).

- after/: every route, both saves, six sizes, light and dark. Stored at 1x (CSS pixels, half the captured 2x) to keep the folder small; diff/ the same.
- diff/: the 144 dark shots that differ (changed pixels in red). Light: 144 of 144 identical.
- states/: the replay stage (`#replay/<code>` from one seeded quick duel on the real engine; both saves, full page) and the pack ceremony (`#collection/packs`, click `.pack-counter-open`, first screen). Light 18 of 18 identical; dark 18 of 18 differ, intended.
- crops/: before | after, dark, 390px phone at 2x: Home (new and veteran), Search and Settings heroes, Daily poster, Review portrait, Story covers and banner, Ladder notice, Pack Counter, Fundamentals folders, replay stage, pack ceremony.
- compare.txt: all three compares. After merging main a7d4946d, a light re-check (phone-390 and desktop, both saves, every route): 48 of 48 identical.

Every dark difference is one of: the stage family and ink panel (night ink-blue), `--pf-blue-deep` (the footer on every page, the agent badge's level digits), the Bulletin and Fundamentals manila, the quiet tab underline (`--pf-blue-line`), the locked Story silhouettes, and `--pf-stage-edge` shadows under ember buttons.
