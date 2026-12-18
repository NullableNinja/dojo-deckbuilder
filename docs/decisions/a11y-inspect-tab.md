# Accessibility lane decisions: the tablet Inspect tab (W2-19)

| # | Decision | Detail and reason | Who | Status |
|---|---|---|---|---|
| A11Y-D5 | The hand's Inspect tab keeps its upward-only hit area, sized `min(-18px, calc(100% - 44px))` above the tab | At the tablet's zoom, the tab is 24–26px tall, so the fixed 18px pad gave a 39–43px target. The pad now grows by whatever reaches 44px. It still never covers the card face (it stays flush with the tab's bottom edge), and the tab doesn't look any different. The study's alternative (long-press plus Read) wasn't needed. | Claude (accessibility lane) | Done |
