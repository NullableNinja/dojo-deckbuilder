// Where a Gold Star goes, in a few words (docs/decisions/pay-stub-names.md NM-9). A Gold Star can be paid before the Card
// Forge opens, so the words say when it does: a star the player cannot spend yet never reads as lost.

/** "for the Card Forge", or "for the Card Forge, which opens at Clearance Level 7" while it is still locked. */
export const goldStarUse = (forgeOpensAt: number | null) =>
  forgeOpensAt === null ? "for the Card Forge" : `for the Card Forge, which opens at Clearance Level ${forgeOpensAt}`;
