# Decisions: story/s1-act-one (Story lane, build slice S1)

Folded into docs/owner-decisions.md by the lead at the end of the Dec 17 push. Design: docs/story/rebuild-2026-12.md (decisions 430-435).

| ID | Decision | Why |
| --- | --- | --- |
| S1-1 | A case keeps its arc's first chapter ID (parry-1, bento-1, ch-006-1, ch-033-1, ch-005-1), replacing decision 435's case-<slug> | The id names the board art, title card and the engine tests built on it; a new id would orphan art and churn tests for no player benefit |
| S1-2 | A case files every Living Dojo chapter of its fighter (`livingDojoNodes`); a v1 or Classic save carries a case as won only when all of them were won | Without it, a one-board case would stop filing the Living Dojo campaign and the lead's first-completion foil |
| S1-3 | A `world.` flag set by an authored story choice is kept on a win, so a later case can call back to it (`worldFlag` conditions) | Callbacks across cases are part of the case bar; random events still cannot set world flags (package-check) |
| S1-4 | Carl's case: the refund drawer key is picked up on the way past (it opens the door), and the goal is the two pupils behind it | Landing exactly on a key completed the old key-and-door goal in 2-3% of seeded runs; picking it up in passing gets 12% from the bot and is readable on the space sheet |
| S1-5 | A case pays 8 Gold Stars on first clear plus its arc's 6 (14 a fighter in Act I; was 15 for Parry, 12 for the cut arcs) | Keeps each fighter's Story Gold Stars close to what they were; the economy lane owns the final numbers |
| S1-6 | Act I's elite, the Boss Blitz Snack-Fu 5000, stands on Carl's case, where it stood before (his third chapter) | The act's one Boss Blitz fight stays in Act I and stays optional (an elite wing) |
| S1-7 | The twenty retired Act I chapters are kept as readable Markdown in docs/story/archive/act-one (script, objective, bouts, events) | Lead's request: the best lines stay mineable for later cases; the game never loads the folder |
| S1-8 | The case bar is the package guide's own targets, 12 first-run and 6 replay-only events of the case's own (decision 432 said 10 and 4), now errors for a case; a case's elite may be its hardest bout | Act I met the guide's targets with room to spare, so the lower bar would only have let later acts be thinner; the elite is an optional wing, often a Boss Blitz boss on its own terms |
| S1-9 | On load (Story home and Home's docket line) each saved arc is read against the package's current chapters: entries for chapters the arc no longer holds are dropped and `complete` is worked out again (`alignArcs`) | Codex on #111: a save that won Parry's old chapters 1-3 but not 4 kept `complete: false` and locked Carl and Bento with the docket saying "caught up". One generic rule for every act that becomes cases, rather than a per-act reset |
| S1-10 | Story's picker, Ledger and loading state are the page's `<main>`; the board, its receipt and the Night Shift desk already render their own, so every Story view has exactly one | Accessibility lane: #campaigns/story had no main landmark |
