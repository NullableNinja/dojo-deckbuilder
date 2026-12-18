# W2-14: the mat's stand card (sprites lane)

Design study W2-14 (MAT-6). Presentation only: no rules, engine or preview numbers change. Portrait rules plus
`app/mat/phone-hand-fan.tsx`; the short-landscape rules belong to the mobile lane's W2-01 and were not touched.

| # | Decision | Why |
|---|---|---|
| 1 | Upright phones anchor the stood card at the hand's foot (`bottom: 8px`, it was `calc(100% - 64px)`, above the hand). Measured top of the card: 202–351px at 360/390/412 (it was 142 at 390). | The opponent's strip and the ring stay in sight while you read the card. It now covers your own strip and the fan behind it, as the Design Lab's "one card upright, the hand fanned behind it" intends. |
| 2 | The 44px ‹ n of N › pager sits under the card (it was above, against the top bar). | Kept, not dropped: WCAG 2.5.1 and the keyboard path (design study §6). Tab from the card now reaches "Next card" first. |
| 3 | The damage preview is a ghost chunk on the HP bar of the fighter it hits (`app/mat/hp-ghost.ts`): striped `--pf-danger` over the part it would take, the bar's number reads "25 → 23 HP", and its `aria-valuetext` adds ", would drop to 23". The floating chip is gone. | The chip covered the opponent's strip. The bar's own words and value text also reach screen readers, which the `aria-hidden` chip never did. |
| 4 | Upright, the hint under the card carries the numbers ("4 ATK vs 2 DEF if unblocked"); a Defense or Reaction also says its projection in words ("You 25 → 23 HP · 8 ATK vs 6 DEF"). Landscape hides that line. | Upright, your own strip is under the card, so your bar's ghost is out of sight. In landscape the HUDs sit beside the hand, and the extra line would make the stand 15–45px taller in a column that already overflows. |
| 5 | Read and To hand ride in the dock row, either side of the next actions, as 52px squares. To hand returns focus to the card's slot in the fan (`focusHandCard`). | Thumb reach; nothing sits beside the card. |
| 6 | The ghost breathes (opacity, 1.2s) only upright with motion allowed. No `will-change` anywhere (the speed lane's #219 finding). | Reduced motion honoured; no compositor cost. |
| 7 | `tests/mat/stand-preview.test.mjs` is removed: it pinned the preview chip's shared row (docs/decisions/mobile-preview-below-header.md), which W2-14 replaces. Two tests that pinned the HP number as `{hp}/{max}` now pin the new expression, which still shows that one value whenever no card stands. | The decision they pinned is superseded, not weakened. |
| 8 | A lethal preview (the bar would reach 0) is louder: the ghost turns solid `--pf-danger`, the bar's own number becomes a "K.O." tag on danger ("25 → K.O."), and the value text adds ", K.O.". The words come from one helper pair, `hpBarWords` and `ghostValueWords` (`app/mat/hp-ghost.ts`). | The lead's review: the old chip's lethal border had no successor. Text on danger uses `--pf-on-action` (cream on #b83c39 in light, near-black on #f0786d in dark). |
| 9 | Sideways (the two-stack mat from #242), the numbers line under the stood card stays hidden: your own strip sits in the left stack, beside the stand, so a Defense's ghost on your bar is in view (checked at 844×390 with a Defense stood). | The lead's question: the words are only needed where the card covers your bar, which is upright. |

