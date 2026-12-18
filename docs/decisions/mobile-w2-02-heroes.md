# Mobile W2-02: compact phone page heroes

| ID | Decision | Why |
| --- | --- | --- |
| Mobile-52 | On phones (≤600px) every page hero's h1 is screen-reader-only: `.page-hero` (Kata, Fundamentals, Ladder, Personnel, Jobs, Friends, Replay), `SectionHeader` (Rules, Backstory), the Field Manual, Settings, Search and the Card Library's phone heading. The page keeps its h1. One rule in `app/ui/globals.css`. | The shell bar already shows the page title. The big display H1 repeated it, and the Card Library showed it three times. One shared rule replaces Friends' own copy of the same rule. |
| Mobile-53 | A hero intro with a "How it works" toggle shows one line on phones (was two). An intro without one stays whole. `SectionHeader` now uses `HeroIntro`, so Rules and Backstory get the toggle. | One line plus the toggle is the brief. Clamping an intro that can't be opened would cut text the player can never read; the toggle-less ones (Fundamentals) are short. |
| Mobile-54 | Every `.page-hero` tally is the compact chip on phones; previously only four hubs had it. The duplicate phone hero padding and tally sizes in `globals.css` are removed. | One rule for every hub. Kata keeps its second "Next unlock" line (W2-22). |
| Mobile-55 | On phones `SectionHeader`'s photo and footer step aside. | With the title hidden, the 4:5 photo tile set the hero's height (about 110px) for a decorative, `aria-hidden` picture. Tablet and desktop keep it. |
