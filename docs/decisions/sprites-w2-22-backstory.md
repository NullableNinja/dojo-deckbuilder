# W2-22 Backstory: open on the chapter, a Chapters sheet (sprites lane)

Design study W2-22 (learn/STORY-1). Presentation only; the world story text is unchanged.

| # | Decision | Why |
|---|---|---|
| 1 | The contents card (chapter tabs plus its own headline) is replaced by a chapter bar ("The case file · 8 chapters" and a 44px **Chapters** button) that opens a FileSheet listing every chapter, numbered, with the one being read marked (`aria-current="true"`, an ember edge and "Reading"). | On a phone the contents card pushed the chapter a full screen down; the sheet is the shared "open the file" door. |
| 2 | The chapter panel is a `region` labelled by the chapter title (it was a `tabpanel` of the old tabs). The ‹ n of N › pager, swipes, the trackpad and "Next chapter" are unchanged. | Keeps the pager (owner decisions 200 and 233) with honest semantics now that there is no tab list. |
| 3 | A returning reader (the chapter remembered for the visit, as before) opens on that chapter: the reader block jumps under the header at once, never animated. Choosing from the sheet scrolls there with the site's scroll behaviour. | "Opens on the current chapter"; reduced motion is honoured. |
| 4 | Headline: "Approved. Not filed." (was "The field test was approved. The filing cabinet was not."). Two lines at every width we test, one on landscape and tablet. | The old line ran six lines on a 390px phone. **Lead decision** (the owner gave the lead creative freedom over Story copy), 2026-12-18. |
| 5 | The Golden Rule card and the `goldenRule` prop are gone from the Backstory; Quick Start's Setup step keeps its table agreement card. | The rule belongs with the rules, not the lore. |
