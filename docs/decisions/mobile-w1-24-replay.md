# Mobile W1-24: the Replay page stretched on tablet and desktop

| ID | Decision | Why |
| --- | --- | --- |
| Mobile-81 | `.replay-page` gets `align-content: start`: its grid rows keep their own height on a tall screen. | REPLAY-1: the rows stretched to the page, so the hero was ~320px of empty paper and the archive sat far below it (the phones stretched too, by less). |
| Mobile-82 | The shared-replay paste field (`.replay-paste`, also used on #duel) is a paper box at every width; the phone-only copy of that rule is removed. | Bare on tablet and desktop it read as loose text beside a slab of a button. |
| Mobile-83 | Sibling grid pages audited (Duel, Personnel, Kata, Daily, Collection): none stretch; all are pixel-identical to main at all six sizes in both themes. | The brief's point 3. |
