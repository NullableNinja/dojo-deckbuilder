# Decisions: screens/routes-welcome (PR #79)

Folded into docs/owner-decisions.md by the lead at the end of the Dec 17 push.

| ID | Decision | Why |
| --- | --- | --- |
| SN-1 | Old Case Files links | `#case-files` (any case, any slashes) lands on Boss Blitz's Cases tab like `#cases`, rewriting the address bar in place so Back does not bounce. Reason: the owner asked for old links to quietly open the right page; one route and one regex cover both spellings. | Claude (screens lane) | Done |
| SN-2 | Welcome chapter headings | The Welcome chapter keeps its one-line tagline as the intro and files the rest under two real sections, "The Department" and "What Kind of Game Is This?"; the heading that was typed as a paragraph is dropped. No wording changed. Reason: a heading typed as body text never renders as a heading and the phone pager cannot page to it; a test now refuses heading-shaped paragraphs in every chapter. | Claude (screens lane) | Done |
