// The card catalog a Story chapter run deals from (chapter-run.mjs `env.catalog`), read from the game data its bouts are
// played with (createSecondPrintingData in the app and in story:check), so a run never offers a card its bouts cannot
// deal. Data rules only: the fixed starter deck, the Market's decks, and the Equipment subtypes. Never a card's ID or name.

/** The Equipment a Locker Key or an Equipment pool may hand out: the printed subtypes that stay in play. */
const EQUIPMENT_SUBTYPES = new Set(["Weapon", "Gear", "Defense Equipment"]);

/**
 * `data` is engine game data ({ definition, cards }). The starter deck is the definition's fixed deck, one entry per
 * copy; the Market pool is every card dealt to the definition's Market decks, the starters excepted; the Equipment pool
 * is the Market's Equipment.
 */
export function storyCatalog(data) {
  const starterDeck = data.definition.starterDeck.flatMap((entry) => Array.from({ length: entry.count ?? entry.copies ?? 1 }, () => entry.catalogId));
  const starters = new Set(starterDeck);
  const marketDecks = new Set(data.definition.economy.market.decks);
  const market = data.cards.filter((card) => marketDecks.has(card.deck) && !starters.has(card.catalogId));
  return {
    starterDeck,
    pools: { market: market.map((card) => card.catalogId), equipment: market.filter((card) => EQUIPMENT_SUBTYPES.has(card.subtype)).map((card) => card.catalogId) },
  };
}

/** Whether a run may deal this card: it is in the starter deck or one of the run's card pools (the package's or the catalog's). */
export function catalogDeals(env, cardId) {
  if (env.catalog.starterDeck.includes(cardId)) return true;
  return [...Object.values(env.catalog.pools), ...Object.values(env.pkg.cardPools ?? {})].some((pool) => pool.includes(cardId));
}

/** The fields Story's screens show for a card (app/story/story-assets.ts sagaCard): its face, never its program. */
export const STORY_CARD_FIELDS = ["catalogId", "name", "edition", "image", "cardType", "subtype", "fpCost", "focusValue", "zone", "timing", "rulesText", "flavorText", "stats"];

/**
 * What Story's board reads from the game data, built once at build time (vite.config.ts `virtual:saga-cards`) so the
 * board never downloads the rules runtime: the run catalog and each dealt card's face. Same data, smaller file.
 */
export function storyCardIndex(data) {
  const face = (card) => Object.fromEntries(STORY_CARD_FIELDS.filter((field) => card[field] !== undefined).map((field) => [field, card[field]]));
  // A Boss Profile written for a later Boss rules revision is never dealt by Story (the original rules refuse it).
  return { catalog: storyCatalog(data), cards: data.cards.filter((card) => !card.bossRevision).map(face) };
}
