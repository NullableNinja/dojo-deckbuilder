# Decisions: fix/stub-exchange-once (bug hunt, lane L13; SP-2, revived from #158)

Folded into docs/owner-decisions.md by the lead at the end of the push. Details: docs/qa/bug-hunt-2026-12.md (SP-2 and
the design memo). The lead chose option A on Dec 22; wallet ledger v5 replaces it with derived exchanges.

| ID | Decision | Why |
| --- | --- | --- |
| BH-STUB-1 | Each Ticket Stub exchange books to its own ledger source by its order in the career (`stub-exchange:<n>`) | Every exchange is the same lot (rate stubs for one ticket), so the nth exchange is the same entry on every copy and a merge (the larger total of each source) counts it once. Stubs a merge leaves over exchange on the next settle. No new save field: the count is the number of exchange sources in the ledger. |
| BH-STUB-2 | Exchanges booked under a device source before this change stay as they are | Saves may break. Copies that diverged on a build from before this change can still exchange the same stubs once each when they merge. The ledger then holds a stub debt that offsets it: the totals come out right, but a ticket shows early and the next stubs earned pay the debt first. Nothing mints overall. |
| BH-STUB-3 | Wallet ledger v5 lists `stub-exchange` (and the numbered `stub-exchange:<n>` sources a save from between #405 and #407 may hold) among its frozen pre-v5 sources (part D) | The design freezes every pre-v5 source by key; the lead hands this line to the Wallet lane for docs/design/wallet-ledger.md when that lane resumes. |
| BH-STUB-4 | The proof is a seeded two-device sync replay (40 seeds, 30 steps): after every merge the stubs held plus the stubs the tickets cost never exceed the stubs earned, and after both copies merge they equal it | It caught the mint on main (seed 1: 36 stubs' worth from 34 earned) and passes with the fix. |
| BH-STUB-5 | Since #407, every exchange books to ONE source, `stub-exchange`, merged by the larger total of each currency (the lead's #405 note) | Each exchange is the same lot (the rate's stubs for one ticket), so one source holding count x lot merges to what N identical `stub-exchange:<n>` sources did, and never grows: 11,000 stubs had made 3,666 numbered sources (about 240 KB). A test pins the lot; a rate change needs per-rate buckets (v5 C6). |
