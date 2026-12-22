# Decisions: screens/mat-words (new-player pass rows 13 and 14: mat jargon and reused names)

Folded into docs/owner-decisions.md by the lead at the end of the push. Source: docs/qa/new-player-30min.md (#356).

| ID | Decision | Why |
| --- | --- | --- |
| SN-119 | Every Second Printing status (Ink Blot, Scorch, Laminate, Stapled, Denied, Paper Cut, Wet Floor, Barrier, Rush Order, Crumpled) and Gear get a Field Manual entry in plain, number-free words, under On the mat · Statuses (Gear under Terms · Cards and gear). Each status's exact values stay in its own rules data; the Manual says what it does to you ("slower", "the next Hit deals more"). | Row 13: Alice skipped Crumpled, Rush Order, Barrier, Denied and Gear because nothing said what they were. |
| SN-120 | One name for striking back after a Block: Reversal. The mat said "Counter" in its answer words ("Counter with …", "Counter or decline") and Orientation said "Counter with Basic Shin Kick!"; both now say Reversal ("Reversal with …", "Make a Reversal with Basic Shin Kick!"). | Row 13: Reversal and Counter named the same action. |
| SN-121 | Refines the term-slip plan's "no slips on the mat": the live mat stays slip-free, but the Stats sheet, a dialog the player opens on purpose, may carry them. Its Effects list makes each status a tap-to-explain word, and a "Words on the mat" row does the same for Momentum, Combo, Breakthrough, Tempo, Reversal, Kata, Gear and Barrier. tests/learn/field-manual.test.mjs now says exactly that. | Row 13: an explanation where the word is read. The lead's call (option A). |
| SN-122 | Deferred: scene rules "in plain words" are Location card text, so they wait for the card-by-card phase (Phase 1 forbids rewriting card content in bulk). | Row 13, deferred by the lead. |

## Questions for the lead (row 14: names reused; the owner has delegated these calls)

Conservative default for each: nothing is renamed until the call is made.

1. **Alice is both the guide and an exam opponent** (the Fundamentals' second examiner). Proposal: keep Alice as the guide, and give the examiner seat to another fighter, so the guide is never the one you fight. Alternative: keep her as an examiner, but have a different trainer voice the Fundamentals guide.
2. **Two Crash Test Dummies, plus "The Dummy".** Orientation's opponent and the first exam are both the Crash Test Dummy, and the exam is listed as "The Dummy". Proposal: the Orientation sparring partner stays "Crash Test Dummy"; the exam becomes "Dummy Exam" in the training path (copy, not a fighter rename).
3. **"You · Thrifty Underdog" reads like a name.** The mat header and the result card put your rank title right after "You". Proposal: say it as a rank, "You · Rank: Thrifty Underdog", or move the title to the Stats sheet only, where it is already labelled "Rank".

## Decided (row 14, the lead's calls for the owner, Dec 22)

| ID | Decision | Why |
| --- | --- | --- |
| SN-123 | Alice stays both guide and examiner (the lineup is owner decision 158). The double role is said on purpose: her exam card reads "Examiner: Alice (your guide)", and the line before her exam says "Alice runs this exam herself. No favours." Data in content/fundamentals.json (`examinerNote`, `guideLine`), drawn for any examiner that has them. | A guide you then fight read like a reused name. |
| SN-124 | Orientation's partner stays the Crash Test Dummy; the first exam reads "Dummy Exam" in the training path (`pathTitle`). No fighter is renamed. | Two Crash Test Dummies plus "The Dummy". |
| SN-125 | On the mat your side is just "You" (phone strip) and "YOU" (desktop header): no handle or worn title after it, which also saves width on phones. The rank stays labelled "Rank" in the Stats sheet. The result card has no rank line of its own: the "You · Thrifty Underdog" seen there was the mat's strip behind it. | "You · Thrifty Underdog" read like a name. |
| SN-126 | Review fixes for #379. The Stats sheet's effects and words are 44px boxes that clip their term's tap pad, in wrapping rows (the sheet's "ul is a grid" rule is outranked), so no two pads overlap. Checked in a browser at 360 and 390, both themes: 9 boxes, no overlap, no mis-tap at any box's top or bottom edge. Reversal everywhere a player reads it: Formless's Orientation line, the step brief ("Tap Basic Shin Kick again for a Reversal.") and the mat's coach line; the answer verb reads "Strike back with". Two gists made exact: Paper Cut "Your next Attack or two cost you HP", Stapled "Your next Attack uses the stapled zone, or you discard a card". Flagged, not changed (Phase 1 card text): PF-M042's timing label says "Counter". | The lead's review. |

