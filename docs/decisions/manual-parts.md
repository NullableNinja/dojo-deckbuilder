# Decisions: Field Manual parts and returning to the list (the Manual on phones, app-feel audit)

Folded into docs/owner-decisions.md by the lead at the end of the push. Source: the lead's app-feel audit of #manual on
phones (Dec 22). Ranked findings sent to the lead; this lane fixes the two that are its own (1 and 5). Finding 2 (the
page scrolls as a website: the document scrolls and the search box scrolls away) belongs to the phone-screen primitive
(#414) and is with the lead.

| # | Topic | Decision | Who | Status |
| --- | --- | --- | --- | --- |
| MP-1 | A folded term keeps its own slip | A Manual entry may name `parts` (content/field-manual.json): a part's id, name, one-line gist and the paragraph it starts. A link to `<entry>/<part>` (Term id "merit/timesheet") shows the part's name and gist on its slip, so the payroll's Timesheet ⓘ explains the Timesheet, not Merit. Parts today: Merit's Timesheet and Paid Time Off, Clearance Level's Diploma (the NM-1 and NM-10 folds). | Claude (Daily lane), lead's audit | Done |
| MP-2 | A part has an address | `#manual/<tab>/<entry>/<part>` opens the entry's sheet with that paragraph scrolled to the top and marked by a brass rule and the part's name above it (shape and a label, not colour alone). An unknown part is no link. | Claude (Daily lane) | Done |
| MP-3 | Back to the list after a linked entry | A sheet opened by a link (nothing to go back to) closes to its tab with the entry's row or chip scrolled into view and focused, in its fold, opened if needed. A sheet opened from the list still closes with Back, at the place it was opened from. | Claude (Daily lane) | Done |
