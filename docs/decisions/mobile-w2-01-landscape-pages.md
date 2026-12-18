# Mobile W2-01, part 3: pages on a sideways phone

| ID | Decision | Why |
| --- | --- | --- |
| Mobile-60 | W2-02's compact hero applies to sideways phones too (`(max-width: 1099px) and (max-height: 500px) and (orientation: landscape)`): screen-reader-only title, one-line intro with "How it works", tally chip, no section-header photo. Section-header's older sideways banner rules are removed. | Sideways, about 294px sit between the bars, and Kata, Personnel, Rules and Search opened on a screenful of hero. |
| Mobile-61 | Sideways only, the Daily Bout masthead's title and the Quarterly Review's title step aside (screen-reader-only). | Upright they are part of those pages' newspaper and filing look; sideways they pushed the fight off the first screen. The shell bar names both pages. |
| Mobile-62 | `.pf-pinned-cta` pins on sideways phones as well as upright ones up to 760px. | Daily's fight, Fundamentals' Take the exam and the Case Files' Open the case fell below the fold sideways. This is one shared rule, so every pinned action gets it. |
| Mobile-63 | Sideways, the Quarterly Review's fighter, rules and Start take the right column in place of the Manager's portrait (decorative, `aria-hidden`), and the actions are one column. | Start was ~130px below the thumb bar at 844x390. It is now fully on the first screen at 667, 740, 844 and 915 wide. Pinning it did not help: it ends its container, so sticky has nothing to ride. |
| Mobile-64 | Sideways, the Ladder's fighter-pick hero is no longer a box (its title is the shell bar's): only its record strip shows. Search drops its poster art and intro sideways too. | With the title screen-reader-only, the hero was an empty bordered strip. |
| Mobile-65 | Not done here: the brief's "a slim left rail, or hide the thumb bar on scroll". Conservative default: neither, until the owner picks; both change shell behaviour L7 owns. | Question for the owner in the PR. |
