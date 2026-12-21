# Light stage ember (improve/light-stage-ember)

Built main (90983770) and the branch in their own folders, then from the repo:
`node scripts/probes/shots.mjs --routes home,ladder,campaigns,story,daily,collection --save both --full-page --dist <dist> --out <dir>`.
States no route reaches (the face-off before a Ladder bout and a Boss case stage, the Story stage, the Story dock) come
from `states.mjs` (viewport, six sizes, light and dark, same steady context). `ring.mjs` measures each ember element
against the rendered pixels 3-8px around it (`ratios-before-light.txt`, `ratios-after-light.txt`).

- `after/`: after-shots of every route whose pixels change (home, daily, collection: both themes, six sizes, both saves),
  plus the Ladder route in light (unchanged).
- `states/`: after-shots of the face-offs (Ladder and Boss), the Story stage and dock, both themes, six sizes.
- `diff/`: every diff image (changed pixels in red). Every one is light; all are the ember on a stage.
- `crops/`: before | after, side by side, phone-390 and desktop.
- `compare-routes.txt`: 125 identical, 19 different (all light). `compare-states.txt`: 24 identical, 24 different (all light). Dark: 0 different.
