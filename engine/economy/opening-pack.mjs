/**
 * Opening packs: a house rule (the Care Package, content/rules.json) can hand chosen seats a pack of Market cards,
 * one card per declared slot, shuffled into their deck for this game only. Everything is declared in
 * `definition.openingPack` (content/dojo-game.json): the seats, the slots (by subtype), the rarity and the order of
 * rarities. Nothing here names a card. The pack is chosen with a random stream of its own, seeded from the match's
 * seed, so the same seed always opens the same pack and the rest of the deal does not depend on how it was chosen.
 */
import { Rng } from "../rng.mjs";

/** Mixed into the match seed so the pack's stream differs from the game's own dice. */
const PACK_STREAM = 0x5eedca7e;

/** The pack's random stream for a match seed. */
export const packRng = (seed) => new Rng(((Number(seed) || 1) ^ PACK_STREAM) >>> 0 || 1);

/** The rarity a card counts as: its printed rarity, or the declared one for a card that prints none. */
export const rarityOf = (card, rule) => card.rarity ?? rule.unratedRarity;

/** Where a rarity sits in the declared order; an undeclared rarity sorts after every declared one. */
function rank(rarity, rule) {
  const at = rule.rarityOrder.indexOf(rarity);
  return at < 0 ? rule.rarityOrder.length : at;
}

/** The rarity a slot is drawn at: the declared one when a candidate has it, else the lowest rarity one has. */
export function slotRarity(candidates, rule) {
  const present = [...new Set(candidates.map((card) => rarityOf(card, rule)))];
  if (present.includes(rule.rarity)) return rule.rarity;
  return present.sort((a, b) => rank(a, rule) - rank(b, rule) || a.localeCompare(b))[0] ?? null;
}

/**
 * The pack for one seat: for each slot, one card of that subtype at the slot's rarity, picked from `cards` (the
 * printing's Market cards) with `rng`. Returns { slot, catalogId, rarity } per slot, in slot order. A printing with no
 * card at all for a slot is a data error.
 */
export function choosePack(cards, rule, rng) {
  return rule.slots.map((slot) => {
    const candidates = cards.filter((card) => card.subtype === slot.subtype);
    const rarity = slotRarity(candidates, rule);
    const pool = candidates.filter((card) => rarityOf(card, rule) === rarity);
    if (!pool.length) throw new Error(`Opening pack: the printing has no ${slot.label} card`);
    return { slot: slot.label, catalogId: rng.pick(pool).catalogId, rarity };
  });
}

/**
 * Every seat's pack for a match, or [] when the rule is off. Seats are taken in the declared order and each opens
 * from the same stream, so a table with the rule on always deals the same packs for the same seed.
 */
export function openingPacks(cards, rule, { seed, players }) {
  if (!rule?.enabled) return [];
  const rng = packRng(seed);
  return rule.seats.filter((seat) => seat < players).map((seat) => ({ seat, cards: choosePack(cards, rule, rng) }));
}
