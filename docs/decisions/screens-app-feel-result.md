# Screens: app feel on the Result (Dec 22, 2026)

The owner, Dec 21: "The interface FEELS like a webpage, it doesn't feel like a mobile app yet." This is the Result share
of the app-feel plan: R1, R3 and R4 from the Screens audit. R2 (text links into rows) shipped with H1 in #408, and this
branch builds on it.

## SN-137: the receipt is a summary card, not a statement (R1)

On a phone the paid receipt was six lines of prose: "+14 toward Clearance", the level, "136 points to Clearance Level 2",
"122 of it is Merit only", "Includes the …", "Timesheet: 136 / 1850 today", with four dotted terms. Now it shows:

- the big +Merit with its PAID stamp;
- the level bar, with its label ("Clearance Level 1 · 14 / 150"), the +N tag and the next reward;
- what else was paid (Booster Tickets, Ticket Stubs) as one row of chips;
- the "How it adds up" row.

The Clearance split, Merit only, the Timesheet and any folded pay (a Job Board fee, a Review milestone) are all in
the sheet that row opens (`PayrollSlip`), as they already were, so nothing is lost. The level bar no longer repeats its
numbers in a sentence. `ClearanceEarned` and `timesheetUsageWords` lose their exports, since nothing outside their
modules uses them now.

## SN-138: no document header; the case number is in the stamp; the quote is a speech bubble (R3)

- "CASE 2729" sat at the top right like a document's reference number. The number is now inked into the verdict stamp
  as a fourth line (#2729, 12px mono). The Incident Report sheet keeps "Case 2729" in its eyebrow.
- The winner's line was a pull quote with a brass bar, as on a blog. It is now a speech bubble with a tail below it, in the
  paper tokens, with the speaker's name under the line.

## SN-139: one-line tiles on a phone (R4)

The K.O. Poster and Watch it back tiles had a caption that wrapped to two lines in half a row ("The poster of this /
match"). Short phones already hid it; now every phone width does. The titles say what each tile opens. Tablets and
desktops keep the captions.

Light and dark use the same tokens.
