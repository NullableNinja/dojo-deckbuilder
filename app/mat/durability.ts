// Durability, the Second Printing's optional item-wear house rule (docs/durability-house-rule-plan.md), as the app
// shows it. A Weapon or Armor prints two prices: its permanent price (it lasts the whole match) and its smaller Wear
// price (with Durability on it wears out and can break). The engine decides which one a match charges and whether an
// item breaks; this module only names those facts for card faces, the Market, the mat and the dossier.
// Presentation only: no rule is decided here.
import { analyzeDurability } from "../../engine/durability.mjs";
import { softFailure } from "../platform/soft-failure.ts";

/** The house rule's id in content/rules.json and in a table's `houseRules`. */
export const DURABILITY = "durability";

/**
 * Where a card is being shown. "catalog": outside a match, so both prices are printed. "off" and "on": inside a match,
 * where only the price the table charges matters.
 */
export type WearTable = "catalog" | "off" | "on";

/** Whether a game's rules have Durability on (the variant sets `equipment.durability.enabled`). */
export const durabilityOn = (definition: unknown) =>
  Boolean((definition as { equipment?: { durability?: { enabled?: boolean } } } | null)?.equipment?.durability?.enabled);

/** The wear table for a match, from its game definition. */
export const wearTableOf = (definition: unknown): WearTable => durabilityOn(definition) ? "on" : "off";

/** A Buy button's accessible name; a price under Durability says so, since the glyph beside it is decorative. */
export const buyLabel = (action: string, price: number, worn: boolean) => `${action} for ${price} Focus${worn ? ", Durability price" : ""}`;

/** The items that broke in a batch of engine events (`equipment-broke`, emitted only with Durability on). */
export function brokenItems(events: readonly { type: string; [key: string]: unknown }[]) {
  return events.filter((event) => event.type === "equipment-broke").map((event) => ({ player: Number(event.player), card: String(event.card) }));
}

/** The price fields a card can carry: the edition pack's, plus the engine's `printedFpCost` once a rule reprices it. */
export type PricedCard = {
  fpCost?: number | string | null;
  printedFpCost?: number | string | null;
  fpCostByHouseRule?: Record<string, number> | null;
};

const priceOf = (value: unknown) => {
  const price = Number(value);
  return value === null || value === undefined || value === "" || !Number.isFinite(price) ? null : price;
};

/** What the card costs when it lasts the whole match: its printed price. */
export const permanentPrice = (card: PricedCard) => priceOf(card.printedFpCost ?? card.fpCost);

/** What the card costs with Durability on, or null when it prints no separate Wear price. */
export const wearPrice = (card: PricedCard) => priceOf(card.fpCostByHouseRule?.[DURABILITY]);

/** Whether the card prints a Wear price that differs from its permanent price. */
export function hasTwoPrices(card: PricedCard) {
  const wear = wearPrice(card);
  return wear !== null && wear !== permanentPrice(card);
}

/**
 * How a cost coin reads. `coin` is the big number, `worn` marks the Wear price in use, `other` is the second price
 * printed beside it, and `label` is the accessible wording.
 */
export type PriceTag = { coin: number; worn: boolean; other: { label: "Wear" | "Normal"; value: number } | null; label: string };

export function priceTag(card: PricedCard, table: WearTable): PriceTag | null {
  const permanent = permanentPrice(card);
  if (permanent === null) return null;
  const wear = wearPrice(card);
  if (wear === null || wear === permanent) return { coin: permanent, worn: false, other: null, label: `costs ${permanent}` };
  if (table === "on") return { coin: wear, worn: true, other: { label: "Normal", value: permanent }, label: `costs ${wear} with Durability (normally ${permanent})` };
  if (table === "off") return { coin: permanent, worn: false, other: null, label: `costs ${permanent}` };
  return { coin: permanent, worn: false, other: { label: "Wear", value: wear }, label: `costs ${permanent}; ${wear} with Durability` };
}

/** The two prices in one line, for the dossier and the Library: "7 Focus · 4 with Durability". */
export function priceLine(card: PricedCard) {
  const permanent = permanentPrice(card);
  if (permanent === null) return null;
  return hasTwoPrices(card) ? `${permanent} Focus · ${wearPrice(card)} with Durability` : `${permanent} Focus`;
}

/** How many uses an item of this Quality usually survives with Durability on (the median of its break curve). */
export function typicalUses(quality: string) {
  try { return (analyzeDurability(quality.replace(/\s+/g, "")) as { quantiles: { p50: number } }).quantiles.p50; } catch (error) { softFailure("durability-typical-uses", error); return null; }
}

/** What a Quality means at this table: it only matters with Durability on, and then it says how long the item lasts. */
export function qualityHint(quality: string, table: WearTable) {
  if (table !== "on") return "only matters with Durability";
  const uses = typicalUses(quality);
  return uses ? `usually lasts about ${uses} ${uses === 1 ? "use" : "uses"}` : "wears with each use";
}

/** The rail label of the Quality cell on a card face. */
export const QUALITY_LABEL = "QUALITY";

/** Whether a card is an item that wears with Durability on: it prints a Quality (Weapons and Armor; Gear has none). */
export const wearsOut = (card: { stats?: Record<string, unknown> | null; rail?: { label: string }[] | null }) =>
  Boolean(card.stats?.Quality) || Boolean(card.rail?.some((entry) => entry.label === QUALITY_LABEL));
