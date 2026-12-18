# Decisions: screens/w2-03b-bulletin (design study W2-03, part B: the Bulletin behind the Desk)

Folded into docs/owner-decisions.md by the lead at the end of the Dec 17 push.

| ID | Decision | Why |
| --- | --- | --- |
| SN-78 | The Department Bulletin leaves Home at every width and becomes its own page, #bulletin, in the Desk's Today drawer ("Department Bulletin", "Bulletin" on the narrow top bar, a Mr. Clip tile). Only the Bulletin moves; the Today hub and Quick Start stay where they are (they wait for the owner, W2-10). | The study: "Move only the Bulletin behind the Desk". Home becomes a lobby, the notices one tap away in the menu. |
| SN-79 | The Bulletin page is the same board (`BulletinBoard`), now with an h1 "Department Bulletin" and its week line; Home's section number ("01") is dropped, and its in-folder variant goes with Home's folder tab. Home's folder keeps Card of the day · Forge Five. | One board, one heading level per page; no dead variant. |
| SN-80 | The Weekly Incident's address is #bulletin/weekly-incident (the board opens the Incident and brings it into view), and a result's "Back to Weekly Incident" returns there. The old #home/weekly-incident still lands on it. | Old links and saved results keep working. |
| SN-81 | The Bulletin is open from Level 1, as it was on Home, so the Desk now shows its Today drawer at Level 1 with the Bulletin as its only place (the Daily Bout, Jobs and the Review still open at 4). tests/shell/desk.test.mjs's "Today has nothing at Level 1" becomes "the Bulletin is Today's only place at Level 1". | A new player keeps the notices they had; no closed mode is named. |
| SN-82 | The lead's "Case Files" → "Boss Blitz Cases" follow-up for Home's quick link needs no change here: main already says "Boss Blitz Cases" (#224). | Checked, not repeated. |
| SN-83 | Folded in from the #243 review: the ID sheet's drag handle is a pointer target only (`tabIndex={-1}`, `aria-hidden="true"`). Tap and drag still close the sheet; the × stays the one control named "Close your ID card" for the keyboard and screen readers. shell:check fails if the handle comes back into the tab or reading order. | Two buttons with one name met keyboard and screen-reader users twice. |
