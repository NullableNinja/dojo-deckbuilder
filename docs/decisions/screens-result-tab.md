# Decisions: screens/result-tag-overlap (result screen's Incident Report tag)

Folded into docs/owner-decisions.md by the lead at the end of the Dec 17 push.

| ID | Decision | Why |
| --- | --- | --- |
| SN-70 | From 900px up the headline's Incident Report folder keeps a 34px top margin: 24px for its tab, which rides above the box, plus 10px of air below the sentence above. The rule that set 8px (`.mr-headline .mr-headline-takeaway`) beat the folder's own 26px, so the tab covered that sentence by 15px at 900, 1024 and 1440. Phones (under 900px) still draw the tab inside the one-line chip. | Reported from the #227 review; the tab is part of the folder's look, so it keeps its place and gets room rather than moving inside. |
| SN-71 | The phone chip's tab text goes from 11px to 12px, the result page's own floor. | The result probe failed it at every phone and tablet width. |
| SN-72 | scripts/probes/measure-result.mjs works again: its imports follow the modules' moves (app/mat, app/play, app/learn), it plays each bout to its end through the mat's door (`skipToResult`, so the code-health ratchet holds), and it measures 412, the landscape phone, 900 and 1024 too. It gains one check: a folder's tab must clear whatever sits above the folder. | The probe had been broken since the module moves, and this bug is exactly what it exists to catch. |
