# Decisions: W2-25, Collection tabs on phones

| # | Topic | Decision | Who | Status |
| --- | --- | --- | --- | --- |
| W2-25-1 | Collection tabs under 560px: a 3 x 2 chip grid, not scrolling chips | All six tabs (Packs, Supply, Record, Unlocks, Series, Wardrobe) wrap into two rows of three 44px chips inside the existing sticky strip; the ‹ › steps are hidden there. Reason: scrolling chips would still hide two or three tabs at 360, which is the complaint; the grid shows every tab for 52px more strip height. | Claude (sprites lane) | Done |
| W2-25-2 | Scoped to Collection, in CSS only | The shared PageTabs component and every other page's strip are unchanged; the tabs stay one tablist (arrow keys, Home/End, aria-selected, routes). Reason: presentation only, smallest blast radius. | Claude (sprites lane) | Done |
| W2-25-3 | Selected chip: ink text, blue border and underline | Not a blue fill: dark mode's `--pf-blue` is a light grey, so a filled chip with on-ink text fails contrast there. The border-and-underline reads in both themes and matches the tab underline used elsewhere. | Claude (sprites lane) | Done |
