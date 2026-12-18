# Decisions: story/field-manual-publish (Field Manual batch approval)

The owner delegated the Field Manual's own entries to the lead. The lead approved them as one batch after a check (Dec 18).

| ID | Decision | Why |
|---|---|---|
| FM-1 | The Manual's own entries are published: `draft: true` is gone, and so is W1-25's plumbing (`SHOW_DRAFTS`, `isListed`, `isStamped`, `draftEntries`, the draft stamp and dashed chips, the development-only legend, the Modes "Draft" line, the sheet's `stamp` slot and the shell search's "· draft"). Every entry is listed, searched and linked like the glossary | Lead's batch approval; SN-20 and SN-21 (screens-w1-25.md) are superseded |
| FM-2 | Each entry was checked against the engine and content data, never against hand-typed numbers. Six were wrong and five had one wrong or misleading sentence; all are corrected (per-entry table in the PR) | The lead's check: mechanics text matches the engine |
| FM-3 | The Starter Kit entry is retired, leaving 26 published entries. Kits were retired at cut-over M12 (`app/career/career.ts`): every player gets the same Orientation Kit, and no screen names a Starter Kit | An entry for a thing players can no longer see would mislead |
| FM-4 | Plain English is held by a test: sentences of at most 22 words, every other Manual entry an entry names linked under "See also", and no retired names (Starter Kit, Field Commendation) | The lead's plain-English rules: short sentences, no jargon, terms linked |
| FM-5 | The Manual's "About" box names the game Dojo Deckbuilder. Paper-Fu stays only as the martial art in the Story Bible's canon and in internal save keys | The owner: the game is Dojo Deckbuilder |
| FM-6 | Tempo's switch is called a table rule, as setup names it (Table rules), not a "Field setting", a name no screen shows | Found by the mechanics check |
