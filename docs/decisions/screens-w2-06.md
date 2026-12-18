# Decisions: screens/w2-06-id-sheet (design study W2-06)

Folded into docs/owner-decisions.md by the lead at the end of the Dec 17 push.

| ID | Decision | Why |
| --- | --- | --- |
| SN-73 | Under 600px wide (a phone held upright) the Field Agent ID card rises from the bottom edge as a sheet, full width with rounded top corners, up to 90% of the screen, scrolling inside. Wider screens and a phone on its side keep the card dropping from the badge. | The badge is at the top, but the thumb is at the bottom: a phone player reaches the card's buttons where the thumb rests. |
| SN-74 | The sheet's handle is an 88×44 button (a 44×5 pill on the band) labelled "Close your ID card": a tap closes it, and so does a drag down of 90px or more; a shorter drag snaps back. The sheet follows the finger with `translate`; no animation is added for the drag, and the 0.26s rise runs only when motion is allowed. The × stays. | The study asks for a drag handle with a button equivalent; 90px is about a third of a short sheet, a deliberate pull, not a stray scroll. |
| SN-75 | Escape, the focus trap (`trapTab`) and focus back on the badge are the dialog's own (`useModalDialog`), unchanged. shell:check now taps and drags the handle at 320 and 390 in both themes and fails if the sheet stays open or focus misses the badge. | Kept, and now checked in a browser. |
| SN-76 | The card's order, at every width: the identity row (photo, name, agent number, title and Wardrobe, Clearance line), then Settings · Packs · Saves, then the Clearance meter, then the account strip, then Change your name, the extras and Lighting. On the sheet the photo is 64×76 (from 96×112), so Settings · Packs · Saves land on the first screen. | The study's order; one order at every width keeps one renderer. |
| SN-77 | The drag lives in a small reusable hook, app/ui/sheet-drag.ts (`useSheetDrag`, with the pure `sheetDragOutcome`), so the Play sheets (`PhoneSheet`) can take the same handle later. | One drag rule for every sheet. |
