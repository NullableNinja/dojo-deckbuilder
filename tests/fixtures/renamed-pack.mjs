// Renamed copies of cards for the "no rule reads a card's ID or name" tests (tests/engine/boss-cards.test.mjs,
// tests/engine/boss-v3-rename.test.mjs).
/**
 * Renamed copies of Boss cards: the same cards under new IDs and names, programs unchanged. Card order is kept, so the
 * seeded shuffles and Profile draws are the same, and a game on the renamed cards, its log mapped back, must equal the
 * original's: no Boss rule anywhere reads a card's ID or name.
 */
export function renamedPack(source, ids) {
  const renamed = new Set(ids);
  const idOf = (catalogId) => (renamed.has(catalogId) ? `${catalogId}-RENAMED` : catalogId);
  const renames = [];
  const cards = source.cards.map((card) => {
    if (!renamed.has(card.catalogId)) return card;
    const copy = { ...card, catalogId: idOf(card.catalogId), id: `${card.id}-renamed`, name: `${card.name} (Renamed)` };
    renames.push([copy.catalogId, card.catalogId], [copy.id, card.id], [copy.name, card.name]);
    return copy;
  });
  const programs = Object.fromEntries(Object.entries(source.programs).map(([id, program]) => [idOf(id), program]));
  // Longest first, so a renamed name never half-matches inside another.
  renames.sort((left, right) => right[0].length - left[0].length);
  const mapBack = (text) => renames.reduce((out, [now, was]) => out.split(now).join(was), text);
  return { pack: { ...source, cards, programs }, idOf, mapBack };
}
