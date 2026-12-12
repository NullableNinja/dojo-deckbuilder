// The fixture roster for seeded regression tests: the 41 base fighters at their current IDs, read from the shipped base
// catalog (content/cards.json, which drop-ins never edit). Real play deals every fighter, dropped-in ones included
// (docs/content/README.md); a seeded regression (a fingerprint, a recorded run, a seed-picked scenario) plays on this
// roster instead, so its recorded result stays byte-identical whatever is dropped into content/additions/.
import { readFileSync } from "node:fs";

/** The base fighters' catalog IDs, in catalog order. */
export const BASE_ROSTER = Object.freeze(JSON.parse(readFileSync(new URL("../../content/cards.json", import.meta.url), "utf8")).cards
  .filter((card) => card.cardType === "Character").map((card) => card.catalogId));
const BASE = new Set(BASE_ROSTER);

/** A card list with only the base roster's fighters (every other card kept, in order). */
export const onBaseRoster = (cards) => cards.filter((card) => card.cardType !== "Character" || BASE.has(card.catalogId));

/** Engine game data (engine/rules-loader.mjs) dealing only the base roster's fighters. */
export function baseRosterData(data) {
  const cards = onBaseRoster(data.cards);
  return cards.length === data.cards.length ? data : { ...data, cards, byId: new Map(cards.map((card) => [card.catalogId, card])) };
}

/** Pins an app roster list (app/ladder/run-kit.ts FIGHTERS, read at deal time) to the base roster, in place, for this test
 * file's process only. */
export function pinRoster(list) {
  const pinned = list.filter((id) => BASE.has(id));
  list.splice(0, list.length, ...pinned);
  return list;
}

/** Pins a card list (the generated app/data/cards.json `cards` or app/data/card-index.json `fighters`) to the base
 * roster, in place, for this test file's process only: every non-base fighter is spliced out, every other card kept. */
export function pinCards(cards) {
  const pinned = onBaseRoster(cards);
  cards.splice(0, cards.length, ...pinned);
  return cards;
}
