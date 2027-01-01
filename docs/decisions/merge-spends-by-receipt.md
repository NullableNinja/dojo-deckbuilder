# Cloud merges charge a spend once, by the spend's own id (SP-1, SP-3)

December 2026, test-integrity lane (R1), from the spend-door sweep (docs/qa/bug-hunt-2026-12.md).

## SP-1: a pack or foil draw is its own receipt

A pack is rolled from the career seed and the pack serial. Two offline copies of one career that open the same series
therefore open the same pack, and the career merge already keeps one pack-history entry for it. Before this change,
each copy booked the ticket (or Foil Sheet) to its own device source, so the merge charged both.

Now `openBooster` and `drawFoil` (engine/economy/packs.mjs) book the spend through `bookReceipt`, the same door match
receipts use, under the pack's own receipt id `packReceiptId`: the career seed, the kind (booster or foil draw), the
series, the serial and the cards drawn. Two copies of the same pack book the same entry, and the ledger merge (the
larger total of each source) counts it once. Anything that differs is a different pack with its own charge:

- another career's pack at the same serial (a different seed);
- a copy that owned different cards and so rolled a different pack;
- a different series at the same serial.

No per-card or per-series rule is involved. The pack sources share the receipt cap and archive
(engine/economy/receipt-ledger.mjs), so the ledger stays bounded.

Packs opened before this build stay booked to their device source. Saves can break, so no move is made for them.

## SP-3: the Workshop record merges by entry id

The Workshop record (Gold Stars, `paper-fu-forge-workshop-v1`) used to sync newest-wins. A Personnel Track level
filed on one device and a card refined on another lost one of the two.

The save manifest's `merge` field now also takes a keyed merge, `{ entriesBy: { list: [id fields] } }`. Cloud sync
merges such a record generically:

- each named list is unioned by its entries' own id;
- the newer copy's entries come first;
- the older copy adds only the entries it alone holds;
- every other field is the newer copy's;
- a field that is a map in both copies (the Specialty and Cross-Training picks) takes both copies' keys.

The Workshop names grants by `source`, spends by `kind`, `target` and `option`, and refinements by `catalogId`. A
spend made on both devices is charged once, and each device's own spend stands. Merging again adds nothing.

### Returned spends stay returned (lead's decision: tombstones)

A Gold Star spend can be returned in the visit it was made (`returnSpend`), and a player must always be able to do
that, even after a sync carried the spend to the cloud. A return therefore leaves a tombstone in the record's
`returned` list: the spend's own `kind`, `target`, `option` and time. The manifest names it
(`tombstones: { list: "returned", removes: "spends", until: "at" }`), and the keyed merge unions tombstones like any list.
Before the union, it removes from each copy every spend with the same id whose time is not later than a tombstone's.
So another device's copy of a returned spend never comes back, while a spend bought again after the return (a later
time) stands. The refinement and the Specialty or Cross-Training pick of a removed spend go with it, because
`cleanWorkshop` keeps a refinement only on its spend and a pick only while its own level is filed.

### The Workshop's list cap keeps the newest entries

`cleanWorkshop` caps each list at 512 entries. It used to keep the first 512 stored. Past the cap that dropped the newest
spends and tombstones, and a dropped tombstone lets another device's copy of its spend come back. It now keeps the 512
newest by `at`, in their stored order: a merged list is not in time order, so the end of the list is not the newest.
An entry with no readable time counts as the oldest. Only a tombstone more than 512 returns old can be dropped, and only
the spend it cancelled can then return.
