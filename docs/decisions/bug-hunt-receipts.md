# Decisions: fix/receipt-wallet-sources (bug hunt, lane L13; RS-1)

Folded into docs/owner-decisions.md by the lead at the end of the push. Details: docs/qa/bug-hunt-2026-12.md (RS-1 and
the design memo). The lead chose option A on Dec 22; wallet ledger v5's receipts replace it.

| ID | Decision | Why |
| --- | --- | --- |
| BH-RS-1 | A receipt's own wallet items (tickets, stubs, Foil Sheets) book to the receipt's own ledger source (`bookReceipt`, engine/economy/wallet.mjs), at every filing path: a match, a Ladder run, each Quarterly Review milestone, and `grantOnce` (contracts, punch cards, events) | Two devices that file the same receipt book the same entry, so a merge (the larger total of each source) counts it once. Anything the state had not booked stays its device's. Merit was already right (it merges as a pair). |
| BH-RS-2 | A source is named by two FNV-1a hashes of the receipt id (`receipt:<about 64 bits>`), not the id | A real id names every fighter, so a free-for-all's source would be about 160 bytes. Hashed, a source is about 80 bytes; a test fails above 100. A name shared by two receipts would merge to the larger: a loss, never a mint. |
| BH-RS-3 | Each Quarterly Review milestone books on its own | A milestone is its own receipt, so a device that reached fewer milestones still merges each once. |
| BH-RS-4 | The sources grow by one per paying filing until wallet ledger v5's part D eviction bounds them; that must land before v5 ships | About 0.9 MB a year for a heavy player against a 4 MB record. The lead hands this line to the Wallet lane for docs/design/wallet-ledger.md when that lane resumes. |
| BH-RS-5 | The proof is a seeded two-device sync replay (40 seeds, 30 steps, ten shared receipts): after every merge the tickets and Foil Sheets held never exceed what the receipts filed pay, and after both copies merge they equal it | It fails on main and passes with the fix. Tickets and Foil Sheets only: stubs exchange (SP-2) is fixed on its own branch. |
