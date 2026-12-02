# Card library redesign — owner review
Base: b06fb4f9642b3f551b3084c4b4104911b3d67aed (597 canonical cards). Proposed: 656 cards, 59 new, 209 revised, 388 unchanged.
 
The 49 experimental candidates retain their actual prior draft as a Before card, independently of their New classification. The ten entirely new designs have no Before record.

The authoritative review overlay is `proposal.json`. It contains the complete additions, revisions, proposed effect handoffs, durability classes, status definitions and combo policy. The active `content/cards.json` and engine remain untouched. Run `node scripts/generate-card-redesign.mjs` to regenerate the static review and full proposed catalog under `public/redesign/data/`. Run `node --test tests/card-redesign-review.test.mjs` to check the projection.

Open `/redesign/index.html` on the repository's Vite dev server or a static server rooted at `public/`. The former owner-local prototype was not accessible from this session; this page is an independent replacement, not an exact visual reconstruction.

## Decisions requiring playtest and integration
- Hidden condition starts at 100; subtract class wear then make a seeded 1–100 roll before granting the item benefit. At zero or on a failed check, scrap it. First-attempt risk is deliberate. Disposables retain their explicit sacrifice. No automatic reset or repair of a broken item.
- Status IDs are stable; display Inkblot, Laminate, Crumpled. Red Tape and Short Circuit are absent from the proposed status system. Static Shock is a separate status and is retained. Specific cards can interact with existing statuses, but no new automatic global combinations are added.
- The 59 Learned Combos are manually activated for 100 Momentum in one independent slot; old triggers must be migrated, not executed in parallel. Individual rules text and structured handoff describe the design, not a certified engine implementation.
- Proposed effects in the overlay are not a drop-in engine contract. Some entries specify only additive riders; preserve existing base effects where appropriate. The engine team must resolve legal windows, condition and target binding, event deduplication, old hard destruction caps, and any unsupported actions before promoting this catalog.
- All numbers are untested design defaults. No production rules, engine, packs, saved games, artwork, or generated app data were modified. Before release, update canonical game/rules data, engine schema and behavior, tests, tutorials and glossary, collection/packs eligibility and artwork mappings.
