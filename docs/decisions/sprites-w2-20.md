# Decisions: W2-20, the Pack Counter as a game screen

| # | Topic | Decision | Who | Status |
| --- | --- | --- | --- | --- |
| W2-20-1 | Split in two PRs | Part A, the counter (bag, swipe, ‹ 2 / 9 ›, wallet chips); part B, the opening (full-bleed ceremony, 3 + 2 deal, reveal thumbs with FOIL stamps). Reason: two reviewable pieces, as the lead allowed. | Claude (sprites lane) | Done |
| W2-20-2 | Phones (≤700px): one column, the bag big and centred | The bag is `min(70vw, 260px, 78cqi)` (the counter's own width caps it, so a 360px phone's tilted bag is never clipped) at a 3° tilt, under the series, its count, bar and wallet, over the one button. | Claude (sprites lane) | Done |
| W2-20-3 | A swipe on the bag changes series; ‹ 2 / 9 › says where you are | The bag reads a sideways swipe with the app's own pager rule (`swipeDirection`, no wrap-around) and owns its drags (`data-pager-ignore`), so it never also turns the Collection tab. "‹ 1 / 9 ›" under it counts every series and steps with named 44px buttons ("Next series: Pressure Point"). Phones only; wider screens choose from the row of bags. | Claude (sprites lane) | Done |
| W2-20-4 | The radio group stays | The row of small bags under the counter keeps `role="radiogroup"`, `aria-checked` and arrow keys, and follows a swipe or a step. It stays the keyboard and screen-reader way to choose; the swipe is an extra for thumbs. | Claude (sprites lane) | Done |
| W2-20-5 | Wallet chips | Tickets and Petty Cash as two paper chips on the stage ("3 Booster Tickets", "13,300 Petty Cash", brass-edged); they stay the Open button's description. | Claude (sprites lane) | Done |
| W2-20-6 | Motion | The bag's small rise on a series change runs only with motion allowed; reduced motion simply swaps it. No haptics here (nothing is opened). | Claude (sprites lane) | Done |
