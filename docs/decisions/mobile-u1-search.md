# Decisions: mobile/u1-search (PR #83)

Folded into docs/owner-decisions.md by the lead at the end of the Dec 17 push.

| ID | Decision | Why |
| --- | --- | --- |
| Mobile-5 | Search filter chips: one owner (app/shell/search-page.css); 2-column grid on phones, one row from 740px | Three stylesheets set the chips' flex and the last to load won, so on phones they squeezed until labels broke and at 820 four split 3 + 1. Phones get a 2×2 (an odd last chip spans the row); 761–1100 puts the chips on their own full row under the heading; wider keeps them beside the total. Below 341px the decorative type disc is hidden so "Field Manual" stays on one line. |
| Mobile-6 | Search group colours follow the live group types; Places is mid grey at night | The group types merged into "manual" but the CSS still coloured the retired glossary/ruling/house-rule, so Field Manual's disc was blank. At night --pf-blue-deep is the page colour, so the Places disc disappeared. |
| Mobile-7 | "Show all N" spans its list on phones | A full-width closer reads as the end of the list, and the count can't push the label onto a second line. |
