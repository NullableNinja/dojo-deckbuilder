# Decisions: screens/w1-29-collected (design study W1-29)

Folded into docs/owner-decisions.md by the lead at the end of the Dec 17 push.

| ID | Decision | Why |
| --- | --- | --- |
| SN-26 | Owning a card is "Collected" everywhere players read it in the Card Library and the Collection: the tile stamp, the filter chips ("Collected" / "Uncollected"), the Pack Counter and binder counts, "Recently collected", "Foil collected", "Collect all N to unlock". Code ids (`filed`, `unfiled`) stay. "Filed" keeps its other meanings (the Dojo Binder favourite stamp, filed match results and receipts), and the pack-opening strings are left to W1-20. | Five names for one idea confused players (COLL-4); the Library already said "collected". |
| SN-27 | The score is a "Collector score" whose one-line explainer opens on a tap (a 44px `<details>`), replacing a hover-only tooltip. | Tooltips do nothing on touch. |
| SN-28 | The Card Library says, in one line, that starter-deck cards count as collected while a series page counts only cards collected from its packs; the "Reprinted cards (N)" link becomes "Your renamed cards (N)". | It explains "100 collected" next to "0 of 62", and why the renamed count grows as you collect more. |
