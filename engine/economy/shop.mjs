/**
 * The Supply Cabinet (docs/collection-packs-plan.md, section 6): a spendable balance that lifetime Merit fills, and the
 * collection items it buys at fixed prices from content/shop.json.
 *
 * Merit is never spent and never lowered, so a Clearance Level can never fall. The balance is derived, not counted:
 * earned = lifetime Merit x the printed rate, spent = the sum of the purchase receipts kept in the career. A hand-edited
 * counter therefore cannot inflate it, and two devices merge by the union of their receipts (engine/economy/collection.mjs).
 *
 * Pure and deterministic, like the economy it is bound to: no clock, no randomness, no storage. The caller passes the
 * receipt id and time.
 */

/** What a shop may sell, by item kind. Everything else (Merit, levels, Gold Stars, fighters, match strength) never is. */
const SELLABLE_KINDS = /* @__PURE__ */ Object.freeze(["booster-ticket", "foil-sheet"]);
/** Words that would make the shop a pressure machine. A shop file that uses one as a key is refused. */
const PRESSURE_KEYS = ["expires", "until", "timer", "countdown", "rotation", "daily", "weekly", "limited", "discount", "bundle", "streak", "login"];

/** Every problem with a shop file, in plain words (an empty list means it is fair to ship). */
export function shopProblems(shop) {
  const problems = [];
  const keysOf = (value) => (value && typeof value === "object" ? Object.entries(value).flatMap(([key, inner]) => [key, ...keysOf(inner)]) : []);
  for (const key of keysOf(shop)) if (PRESSURE_KEYS.some((word) => key.toLowerCase().includes(word))) problems.push(`"${key}" is a pressure mechanic; the shop has fixed prices and no timers`);
  if (!(shop?.currency?.perMerit > 0)) problems.push("currency.perMerit must be a positive number");
  const ids = new Set();
  for (const item of shop?.items ?? []) {
    if (ids.has(item.id)) problems.push(`item "${item.id}" is listed twice`);
    ids.add(item.id);
    if (!SELLABLE_KINDS.includes(item.kind)) problems.push(`item "${item.id}" sells "${item.kind}", which is never sold`);
    if (!Number.isInteger(item.price) || item.price <= 0) problems.push(`item "${item.id}" needs a whole, positive price`);
    if (!Number.isInteger(item.count) || item.count <= 0) problems.push(`item "${item.id}" needs a whole, positive count`);
  }
  return problems;
}

/** Bind the shop to one shop.json and one economy (engine/economy/collection.mjs createEconomy). */
export function createShop(shop, economy) {
  const problems = shopProblems(shop);
  if (problems.length) throw new Error(`content/shop.json: ${problems.join("; ")}`);
  const itemById = new Map(shop.items.map((item) => [item.id, item]));
  const foilChance = economy.foilRules?.chance ?? 0;

  /** The balance: what lifetime Merit has filled, what receipts have spent, and what is left (negative means owed). */
  function balance(state) {
    const earned = Math.floor((state.merit + (Number(state.meritOnly) || 0)) * shop.currency.perMerit);
    const spent = (state.purchases ?? []).reduce((sum, receipt) => sum + receipt.price, 0);
    return { earned, spent, left: earned - spent, owed: Math.max(0, spent - earned) };
  }

  /** The odds line printed on an item that holds chance, generated from the data; null for a direct item. */
  function oddsLine(item) {
    if (item.kind !== "booster-ticket") return null;
    const percent = Math.round(foilChance * 1000) / 10;
    return `${economy.cardsPerPack} cards you do not own yet from the series you choose; each card has a ${percent}% chance to be foil.`;
  }

  /** Why an item cannot be bought right now, or null when it can. */
  function buyBlocker(state, itemId) {
    const item = itemById.get(itemId);
    if (!item) return "unknown-item";
    if (state.openDojo) return "open-dojo";
    const { left, owed } = balance(state);
    if (owed > 0) return "owed";
    if (left < item.price) return "short";
    // A pack is only sold while a series is open to it, so a bought ticket can never turn into Merit.
    if (item.kind === "booster-ticket" && economy.ticketUse(state) !== "packs") return "nothing-to-open";
    return null;
  }

  /** Buy one item: the receipt is filed and the item paid into the wallet. Merit is never touched. */
  function buy(state, itemId, { id, at = null }) {
    const blocker = buyBlocker(state, itemId);
    if (blocker) return { state, error: blocker, receipt: null };
    if ((state.purchases ?? []).some((receipt) => receipt.id === id)) return { state, error: "duplicate-receipt", receipt: null };
    const item = itemById.get(itemId);
    const receipt = { id, item: item.id, kind: item.kind, price: item.price, count: item.count, at };
    const wallet = { ...state.wallet, [item.kind]: (state.wallet[item.kind] ?? 0) + item.count };
    const settled = economy.settle({ ...state, wallet, purchases: [...(state.purchases ?? []), receipt] });
    return { state: settled.state, error: null, receipt };
  }

  return { currency: shop.currency, items: shop.items, itemById, balance, oddsLine, buyBlocker, buy };
}
