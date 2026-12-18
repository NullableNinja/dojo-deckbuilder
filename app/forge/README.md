# app/forge: the Card Forge and the Workshop

Two things share this folder:

- **The Card Forge** (`#forge`): make a card that really plays, keep it in the binder, star up to five into the Forge
  Five (they join the Market in your own matches against the computer), share it, spar it, and read its performance
  review.
- **The Workshop**: Gold Stars and what they buy. Card refinements, and each fighter's Personnel Track (ten levels in
  five ranks, Temp to Partner).

Each module's header says what it owns; this note is the map.

## The reward door

This folder **earns nothing and pays nothing**. It only reads the career (`careerStore.get`); it never calls
`fileResult`, `fileIdeaPay` or `grantRewards` (app/career/career.ts), the one reward door.

- **Gold Stars are worked out, not paid here.** The wallet (`stampWallet` in workshop.ts) adds what the career already
  earned through the reward door (Gold Stars on the Clearance Level track, `levelStamps`; and for completed series,
  `seriesStamps`) to the grants kept in the Workshop record.
- **The Workshop's grants are the one exception:** Story Mode's Gold Stars, earmarked for the fighter whose case paid
  them. They come from the Story engine's chapter and arc grants (`finishRun`), and app/story/story-home.tsx files
  them straight into the Workshop record through `story-stars.ts`, once per grant key. They never pass through
  `careerStore`, because a Gold Star is the Workshop's currency, not the career's.
- **What Gold Stars buy** is recorded in the Workshop record on this device (`workshop-store.ts`), never in the
  career. The record is part of the save (app/platform/save-manifest.ts), so save files and cloud save carry it.
- **No Merit, ticket or level** is ever moved by the Forge. A forged card's matches pay through the reward door like
  any match.

## Where the rules live

- **Forge menu and prices:** content/card-forge.json, checked by engine/custom-cards.mjs. The engine refuses a spec
  outside the menu, so a forged card can never break a match.
- **Personnel Track, ranks and Gold Star sources:** content/fighter-upgrades.json. Its perks are played by
  engine/seat-upgrades.mjs.
- **Which matches carry what Gold Stars bought:** `workshop-table.ts`, the fairness rule.
- **The plans:** docs/card-forge-v6-plan.md (the Forge), docs/card-forge-v5-plan.md part B and
  docs/design/gold-stars-fighter-track.md (the Workshop), docs/design/fighter-ranks-study.md (ranks).

## Map

| Area | Modules |
|---|---|
| The Forge's pages | `card-forge-page.tsx`, `forge-page-state.ts`, `forge-page-tools.ts`, `forge-home.tsx`, `forge-screens.tsx`, `forge-card-screen.tsx`, `forge-how-to.tsx`, `forge-words.tsx`, `forge-segment.tsx` |
| Building a card | `card-forge.ts` (the design and its rules), `forge-flow.ts`, `forge-builder.tsx`, `forge-steps.tsx`, `forge-layout.ts`, `forge-readiness.ts`, `forge-changes.ts`, `forge-pricing.ts`, `forge-slip.tsx` |
| The art desk | `forge-art-desk.tsx`, `forge-scene.ts`, `forge-scene-view.tsx`, `forge-layer-geometry.ts`, `forge-starters.ts`, `forge-assets.ts`, `forge-pose-search.ts`, `forge-pose-sheet.tsx`, `forge-history.ts`, `forge-pictures.ts` |
| Drafts | `forge-draft.ts`, `forge-draft-keeper.ts` |
| The binder and the Forge Five | `forge-binder.ts`, `forge-binder-store.ts`, `forge-binder-actions.ts`, `forge-binder-panel.tsx`, `forge-removals.ts`, `forge-five.ts`, `forge-five-row.tsx`, `forge-showcase.tsx`, `forge-table-ids.ts` |
| Sharing | `forge-code.ts` (the share link), `forge-postcard.ts`, `forge-sharing.ts` |
| Testing a card | `forge-match-launch.ts` (practice match), `forge-sparring.ts`, `forge-sparring-panel.tsx` |
| Performance review | `forge-ledger.ts`, `forge-ledger-store.ts`, `forge-ledger-record.ts`, `forge-review.tsx` |
| The Workshop (Gold Stars) | `workshop.ts` (the rules), `workshop-store.ts`, `workshop-table.ts`, `workshop-row.tsx`, `workshop-stamp.tsx`, `forge-gold-stars.tsx`, `forge-gold-notice.ts`, `story-stars.ts` |
| Ranks | `fighter-rank.ts` (the title on the mat and the Face-off) |
