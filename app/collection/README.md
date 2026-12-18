# app/collection: the Collection

What a player collects and how they get it: booster packs and their opening, the card series, foils, the Supply
Cabinet, Lost & Found, cosmetics and the Wardrobe, the Dojo Record and Unlocks tabs, and a new career's first pack.
Each module's header says what it owns; this note is the map.

## The reward door

This folder **never pays anything itself**. Merit and every match's or event's pay come through the one reward door,
`careerStore.fileResult` / `fileIdeaPay` / `grantRewards` (app/career/career.ts, all ending in `filePaid`). The Collection only **spends or files** through the career store, and each call is the engine's rule
(engine/economy/), not this folder's:

| Call | Used by | What it does |
|---|---|---|
| `careerStore.openBooster(series, { grantId? })` | `career-pack-opening.tsx` (the Pack Counter and the first pack) | Spends one Booster Ticket on a pack of new cards. A `grantId` makes it once per career (the first pack). |
| `careerStore.drawFoil()` | `foil-draw.tsx` | Spends one Foil Sheet on one foil. |
| `careerStore.buy(itemId, shop)` | `shop.ts` (the Supply Cabinet) | Spends Petty Cash at a fixed price from content/shop.json; no timers, no random packs for money. |
| `careerStore.claimCard(card, { grantId })` | `lost-and-found-pack.ts` | Files one found card, once a day per career (`claimedGrants`). |

Completing a series is noticed inside those same calls. The engine (`claimSeries` in engine/economy/packs.mjs, run by
`settle`) pays the wallet part of its rewards (Foil Sheets) once and records the series in `claimedSeries`, so a
completion found by a pack, a foil or a Lost & Found pick is paid the same way, and only once. Its fighter, title and
Gold Stars need no payment: they follow from the completion itself (the Workshop counts the Gold Stars,
app/forge/README.md).

## Where the rules live

- **Packs, series, foils, the level track:** content/packs.json and content/editions/second-printing/series.json,
  read by engine/economy/ (`openBooster`, `drawFoil`, `revealPlan`, `firstPackOffer`).
- **The shop:** content/shop.json and engine/economy/shop.mjs.
- **Cosmetics:** content/cosmetics.json.
- **The plan behind it all:** docs/collection-packs-plan.md.

## Map

| Area | Modules |
|---|---|
| The page | `collection-page.tsx` (tabs), `collection-shelf.tsx`, `collection-record.tsx`, `collection-unlocks.tsx`, `next-unlock.ts`, `collection.ts` (the read model) |
| Opening packs | `pack-counter.tsx`, `career-pack-opening.tsx`, `career-pack-ceremony.tsx`, `pack-ceremony.tsx` and `pack-ceremony-parts.tsx`, `pack-reveal.ts`, `pack-reading.ts`, `pack-card-dossier.tsx`, `pack-haptics.ts`, `paper-bag.tsx` |
| The first pack | `first-pack-offer.ts` (whether), `first-pack.tsx` (Orientation's result), `first-pack-entry.tsx` (Home's chip and the early gate) |
| Series | `series-binder.tsx`, `series-progress.ts`, `series-celebration.ts` and `series-celebration-host.tsx`, `series-certificates.tsx` |
| Foils | `foil-draw.tsx`, `foil-sheet-adapter.ts`, `foil.css` |
| Supply Cabinet | `shop.ts` |
| Lost & Found | `lost-and-found-pack.ts`, `lost-and-found.tsx`, `lost-and-found-row.ts` |
| Ownership marks and filters | `ownership-mark.tsx`, `ownership-filter-chips.tsx`, `collection-filter.ts` |
| Cosmetics | `cosmetics.ts`, `granted-cosmetics.ts`, `wardrobe.tsx`, `cosmetics.css` |
| Level-up ceremony | `deferred-ceremony.ts`, `deferred-ceremony-mount.tsx` |
| Retired matches | `use-retired-codes.ts` |
