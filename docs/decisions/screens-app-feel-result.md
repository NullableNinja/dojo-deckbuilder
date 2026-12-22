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

## SN-138: no document header; the case number by the Merit; the quote as a speech bubble (R3)

- "CASE 2729" sat at the top right like a document's reference number. The header line is gone. The first draft inked
  the number into the verdict stamp, but the review (Dec 22) found it crowded the stamp: the round stamp spilled its
  ring at 360, and the rect stamp covered SPEED and the vs row. The stamps are back to their size before this PR. The
  case is now one small line at the end of the Merit row, "Case #2729", which screen readers read too. The loss stamp
  drops its "File 2729", so the number shows once. The Incident Report sheet keeps "Case 2729" in its eyebrow.
- The winner's line was a pull quote with a brass bar, as on a blog. It is now a speech bubble that starts with its
  speaker's portrait (yours when you won, the opponent's when they did), with the bubble's tail pointing at it. That
  works the same on a phone, where the card is above, and on a desktop, where it is to the left.
- The new ring check found an older spill: the loss stamp's "OPEN" ran 7px past its ring at every phone width, because
  the impact face is wide and the "long word" step-down only started past seven characters. It now starts past three
  letters (K.O. keeps its size), and in the 72px ring at 360 a long word is 15px and the outer lines' tracking is
  tighter. A round stamp sits over the card's corner by design and may touch the SPEED box's edge; the card's numbers
  stay readable.
- `scripts/probes/measure-result.mjs` checks the geometry in every result mode and both themes: a round stamp's words
  inside its ring from 360 to 412, the stamp clear of the card's numbers and the vs row, the case shown once, and the
  bubble's portrait being the speaker's, on the tail's side.

## SN-139: one-line tiles on a phone (R4)

The K.O. Poster and Watch it back tiles had a caption that wrapped to two lines in half a row ("The poster of this /
match"). Short phones already hid it; now every phone width does. The titles say what each tile opens. Tablets and
desktops keep the captions.

Light and dark use the same tokens.
