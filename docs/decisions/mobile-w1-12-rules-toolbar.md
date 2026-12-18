# Mobile W1-12: the Rules toolbar on phones and tablets

| ID | Decision | Why |
| --- | --- | --- |
| Mobile-77 | The pinned Rules strip is one row up to 860px: search and the chapter picker side by side (`grid-template-areas: "search picker"`). It's 50px tall at 360, 390, 412 and 820 (was 179px on phones, 163px on the tablet). The "Search cards and rules" button leaves the strip (the shell's search is one tap away); Return to match stays, and takes its own row only when a match is waiting (it already renders nothing otherwise). | RULES-1: the strip cut its own controls and left ~500px for reading. The row was 68px even after the button went, because `.rules-toolbar` kept a 22px bottom margin. |
| Mobile-78 | The picker's helper line ("Read through a chapter to file it as certified.") and its label are read by screen readers, not drawn, on phones and tablets. The search placeholder reads "Search rules" (its name stays "Search all rules"). | The helper line drew as raw uppercase body text under the strip. "Search all rules" was cut in half a phone. |
| Mobile-79 | A chapter or section jump lands under the strip through `--rules-tools-h` (60px), not a hard-coded 145px. | The skeptic's stale scroll margin. The chapter title now lands 130px below the strip at 360-412 (main: 78px). |
