# W2-22 Quick Start: the first turn as a mini-mat drill (sprites lane)

Design study W2-22 (QS-1). Presentation only: the drill is teaching copy, not the engine.

| # | Decision | Why |
|---|---|---|
| 1 | The first-turn drill (`app/learn/first-turn-drill.tsx`, state in `first-turn-drill-state.ts`) shows a mini-mat: an I·Y·A·H phase rail with the current phase lit (`aria-current="step"`), the mat with a card slot and a Focus counter, and your hand. Basic Jab moves from the hand to the mat when played and Focus goes 0 → 1. | A player sees the three actions change the table instead of reading three captions. |
| 2 | The drill's own "Initiate · 1 of 3" count is gone; the eyebrow names the phase only. The briefing's ‹ › pager ("First turn · 1 of 6") stays. | Two counters stacked one over the other read as two different progress bars. The pager is kept per owner decisions 200 and 233. |
| 3 | The rail and mat are capped at 560px wide. | On desktop a full-width slot is an empty strip; the drill is a phone-sized object. |
| 4 | `.quickstart-first-turn` no longer sets `justify-items: start` (the drill was its only user, and that rule sits in the responsive layer, above components); the drill's text and button keep their start alignment with `justify-self`. | Fixes it at the source instead of overriding it. |
| 5 | The card lands with a 320ms drop and Focus ticks with a 300ms scale, only under `prefers-reduced-motion: no-preference` and without the site's reduced setting. | Honour reduced motion. |
