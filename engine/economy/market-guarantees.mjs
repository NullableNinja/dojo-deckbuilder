/**
 * Balanced opening Market guarantees (definition.tableOptions balancedMarket.whenOn.openingRowGuarantees).
 *
 * A guarantee names a kind of card and a price cap (`maxCost`). With `minChoices`, the cap widens one cost step at a
 * time from maxCost until at least that many different cards of the kind (by Catalog ID) in the table's Market pool
 * fit under it, so the guaranteed slots are not filled by the same few cheap cards game after game. A table whose
 * balancedMarketCaps option is "fixed" (set up before the widening, table revision 3) keeps every cap at maxCost.
 * Nothing here knows a card by name.
 */

const FIXED_CAPS = "fixed";

/**
 * The price cap a guarantee plays with at this table.
 * `pool` is the table's Market pool (one entry per card), `isKind(card, kind)` and `price(card)` read a card.
 */
export function guaranteePriceCap(guarantee, pool, { isKind, price, caps = null }) {
  const printedCap = Number(guarantee.maxCost ?? Infinity);
  const minChoices = Number(guarantee.minChoices ?? 0);
  if (caps === FIXED_CAPS || minChoices <= 0) return printedCap;
  const cheapestFirst = distinctPrices(pool.filter((card) => isKind(card, guarantee.kind)), price).sort((a, b) => a - b);
  // The cap that admits the minChoices cheapest cards; the whole kind when the pool holds fewer.
  const widened = cheapestFirst.length >= minChoices ? cheapestFirst[minChoices - 1] : Infinity;
  return Math.max(printedCap, widened);
}

/** One price per Catalog ID. */
function distinctPrices(cards, price) {
  return [...new Map(cards.map((card) => [card.catalogId, price(card)])).values()];
}
