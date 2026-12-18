# Mobile W1-22: the Card Library opens on card faces

| ID | Decision | Why |
| --- | --- | --- |
| Mobile-69 | The Library starts on the card faces at every width (`chosen ?? "cards"`); the List stays one tap away and is remembered once chosen. | Phones opened the game's best asset as a text list. Load check (perf audit, 390x844 DPR 3, 4x CPU, Fast 3G, #cards, 3 runs): ready 5,617 ms against main's 5,661 ms, blocking 110 ms against 137 ms, same JS. 24 faces cost nothing measurable. |
| Mobile-70 | One "ⓘ About these cards" fold holds the collected note, the symbols and availability, and the two prices (three blocks before), at every width. On a phone it shares a row with the totals, and reads "ⓘ About" there (its name stays "About these cards"). | The note and two folds took about 130px above the search on a 360 phone. |
| Mobile-71 | List / Cards, Sort and Larger cards share one 44px row on phones (the sort keeps its accessible name; the word "Sort" is read, not drawn). The match count is its own short line under it. Search and Filters were already sticky. Sideways, the Library heading loses its box like the upright phone's. | The brief's one row. |
| Mobile-72 | The first card face sits at about y 410 at 360x800, up from about 549; the brief's target is about 300. Not reached: above it are the shell bar, Pack Counter and Card Forge, the All cards / Dojo Binder tabs, totals + ⓘ, the sticky search and the view row. Merging the two button rows would win ~56px; that is an owner call (LP-2 put Pack Counter there). | Question for the owner in the PR. |
