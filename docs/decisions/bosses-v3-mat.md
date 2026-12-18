# Decisions: bosses-v3/mat

Folded into docs/owner-decisions.md by the lead. IDs are left for the lead to assign.

| ID | Decision | Why |
| --- | --- | --- |
| — | The V3 Boss header is its own component (`app/mat/boss-v3-strip.tsx`) chosen by `showsBossV3(game)`; the V1/V2 strip is untouched. | V2 is deleted in step 5; keeping the two apart means that deletion removes files instead of branches. |
| — | On a portrait phone the header is compact: no Boss name or HP (the scoreboard already shows them), one memo line plus a 44 px "+N more" toggle. | At 360 × 800 the full header pushed the hand below the thumb zone; the answer to the next plan is the one thing that must stay visible. |
| — | On a landscape phone (height ≤ 520 px) the strip keeps only the memo line and its answer. | Landscape has roughly 390 px of height; parts and the wind-up meter overlapped the hand. They stay one tap away in "+N more". |
| — | Boss art is looked up by file name with `import.meta.glob` and falls back to a labelled CSS placeholder. | Art arrives from ChatGPT as files; dropping a file in shows it with no code change, and no file is invented here. |
| — | The selected aim button's text colour is set by one unlayered rule in `boss-v3.css`. | An unlayered mat button rule beat the layered one, leaving the selected aim unreadable in both themes; cascade layers can't win against unlayered CSS. |
| — | `scripts/probes/shots.mjs` gains `--launch FILE`, `--click SEL` (repeatable) and `--wait-for SEL`. | Boss fights start from the launch queue behind an intro and a scene card; the harness had no way to reach a mid-fight mat. |
