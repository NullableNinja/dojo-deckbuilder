// The run kit: what a roguelite run carries from bout to bout, and the bookkeeping that changes it. Shared by the
// Corporate Ladder (app/ladder/ladder-run.ts) and Story Mode (app/story-mode.ts) so the two never drift: lucky finds, the
// Supply Closet and vending offers, rerolls, Office Incident effects, the Spare Uniform after a knockout, and the
// engine position (engine/positions.mjs) that carries HP, Max HP, Focus, Equipment and added or shredded cards into
// a normal Quick Duel. Pure and seeded (app/ladder/run-seeds.ts); no rule lives here, and no card is named in code.
//
// The Second Printing runtime pack is imported statically. That costs the Ladder nothing: every chunk that loads this
// module (field-test-page, quick-duel-table) already loads it through app/mat/engine-session.ts (checked in the build
// output, Dec 6).
import cardsJson from "../data/cards.json" with { type: "json" };
import gameDefinition from "../data/game-definition.json" with { type: "json" };
import secondPrintingPack from "../../content/editions/second-printing/runtime.json" with { type: "json" };
import { keyedRng, stepRng, type SeededRng } from "./run-seeds.ts";

export { keyedRng, seedFromText, stepRng } from "./run-seeds.ts";

/** What a run carries. `rerolled` counts rerolls spent per offer key (a Ladder stop, a Story Mode space). */
export type RunKit = {
  hp: number; maxHp: number; added: string[]; removed: string[]; focus: number; equipment: string[];
  spares?: number; rerolls?: number; rerolled?: Record<string, number>; picks: string[];
};
export type Boon = { id: string; name: string; text: string; weight: number; max?: number };
export type Offer = { boon: string; catalogId?: string; label: string; text: string; cost?: number };
export type Card = { catalogId: string; name: string; cardType: string; subtype: string; deck?: string; fpCost?: number | string | null; rulesText?: string };

// Every run deals the Second Printing (cut-over M12): its finds, Locker Keys, offers and names come from the Second
// Printing runtime pack by data rule. The canonical catalog (app/data/cards.json) is read only for the fighters and
// for names the pack does not print.
const CATALOG_CARDS = (cardsJson as unknown as { cards: Card[] }).cards;
const SECOND_CARDS = (secondPrintingPack as unknown as { cards: Card[] }).cards;
/** The starter deck's catalog IDs (content/dojo-game.json): never in a Market. */
const STARTER_IDS = new Set((gameDefinition as unknown as { starterDeck: { catalogId: string }[] }).starterDeck.map((entry) => entry.catalogId));
const EQUIPMENT_SUBTYPES = ["Weapon", "Gear", "Defense Equipment"];
// The Second Printing runtime pack holds only the market cards its engine runs (Techniques and Items), plus the
// rewritten starters it deals as the starter deck (cut-over M1), which a run never offers.
/** The cards a run may add (finds, the Supply Closet, vending, loaners). */
export const RUN_MARKET: Card[] = SECOND_CARDS.filter((card) => (card.cardType === "Technique" || card.cardType === "Item") && !STARTER_IDS.has(card.catalogId));
/** The Equipment a Locker Key may hand out. */
export const RUN_EQUIPMENT: Card[] = RUN_MARKET.filter((card) => EQUIPMENT_SUBTYPES.includes(card.subtype));
/** Names by catalog ID: the Second Printing's, then the canonical catalog's (its fighters). */
const NAMES = new Map([...CATALOG_CARDS, ...SECOND_CARDS].map((card) => [card.catalogId, card.name]));
export const cardName = (catalogId: string) => NAMES.get(catalogId) ?? catalogId;
const SECOND_BY_ID = new Map(SECOND_CARDS.map((card) => [card.catalogId, card]));
/** A run card by catalog ID, as the Second Printing prints it (undefined for a card it does not deal). */
export const runCard = (catalogId: string): Card | undefined => SECOND_BY_ID.get(catalogId);
/** The Character cards (every fighter). */
export const FIGHTERS = CATALOG_CARDS.filter((card) => card.cardType === "Character").map((card) => card.catalogId);

const MARKET_IDS = new Set(RUN_MARKET.map((card) => card.catalogId));
const EQUIPMENT_IDS = new Set(RUN_EQUIPMENT.map((card) => card.catalogId));
/**
 * A kit as the Second Printing deals it: a card kept by catalog ID is the Second Printing card of that ID, and an ID it
 * would not deal there (not in its Market, or a Locker Key that is not its Equipment) is dropped. A run started on the
 * First Printing continues this way (the same rule as the one-collection migration). Unchanged when nothing drops.
 */
export function secondPrintingKit<K extends Pick<RunKit, "added" | "equipment">>(kit: K): K {
  const added = kit.added.filter((id) => MARKET_IDS.has(id));
  const equipment = kit.equipment.filter((id) => EQUIPMENT_IDS.has(id));
  return added.length === kit.added.length && equipment.length === kit.equipment.length ? kit : { ...kit, added, equipment };
}

/** The starter deck by catalog ID, one entry per copy. */
const STARTER_DECK = (gameDefinition as unknown as { starterDeck: { catalogId: string; count?: number; copies?: number }[] }).starterDeck.flatMap((entry) => Array.from({ length: entry.count ?? entry.copies ?? 1 }, () => entry.catalogId));

/** Starter cards still in the deck that a Shredder may remove. */
export function shreddable(kit: Pick<RunKit, "removed">) {
  const left = [...STARTER_DECK];
  for (const id of kit.removed) { const at = left.indexOf(id); if (at >= 0) left.splice(at, 1); }
  return [...new Set(left)];
}

/** Draws `count` distinct items, each by weight, from what is left after the earlier draws. */
export function pickWeighted<T extends { weight: number }>(rng: SeededRng, items: T[], count: number): T[] {
  const chosen: T[] = [];
  while (chosen.length < count && chosen.length < items.length) {
    const left = items.filter((item) => !chosen.includes(item));
    let roll = rng.next() * left.reduce((sum, item) => sum + item.weight, 0);
    chosen.push(left.find((item) => (roll -= item.weight) < 0) ?? left[left.length - 1]);
  }
  return chosen;
}

/** The finds a kit may be offered: under their per-run cap, a Shredder only with something to shred, a nap only when hurt. */
function boonsAllowed(kit: Pick<RunKit, "picks" | "removed" | "hp" | "maxHp">, boons: Boon[]) {
  const taken = (id: string) => kit.picks.filter((pick) => pick === id).length;
  return boons.filter((boon) => (boon.max === undefined || taken(boon.id) < boon.max) && (boon.id !== "shred" || shreddable(kit).length > 0) && (boon.id !== "nap" || kit.hp < kit.maxHp));
}

/** One offer for a find: a card to add, a Locker Key, a starter card to shred, or the find's own words. */
function offerFor(kit: Pick<RunKit, "removed">, boon: Boon, rng: SeededRng): Offer {
  if (boon.id === "requisition") { const card = rng.pick(RUN_MARKET)!; return { boon: boon.id, catalogId: card.catalogId, label: `Requisition: ${card.name}`, text: card.rulesText || "Add this card to your deck." }; }
  if (boon.id === "gear-up") { const card = rng.pick(RUN_EQUIPMENT)!; return { boon: boon.id, catalogId: card.catalogId, label: `Locker Key: ${card.name}`, text: `Start every bout with ${card.name} equipped.` }; }
  if (boon.id === "shred") { const id = rng.pick(shreddable(kit))!; return { boon: boon.id, catalogId: id, label: `Shredder: ${cardName(id)}`, text: `Remove one ${cardName(id)} from your deck for good.` }; }
  return { boon: boon.id, label: boon.name, text: boon.text };
}

/**
 * Lucky finds: `count` boons by weight (the ones in `avoid` left out while enough others remain, so a reroll does not
 * deal the same fixed find again), each dealt as an offer.
 */
export function dealFinds(kit: Pick<RunKit, "picks" | "removed" | "hp" | "maxHp">, rng: SeededRng, boons: Boon[], count: number, avoid: Set<string> = new Set()): Offer[] {
  const allowed = boonsAllowed(kit, boons);
  const fresh = allowed.filter((boon) => !avoid.has(boon.id));
  return pickWeighted(rng, fresh.length >= count ? fresh : allowed, count).map((boon) => offerFor(kit, boon, rng));
}

const REQUISITION: Boon = { id: "requisition", name: "Requisition", text: "", weight: 1 };
const SHREDDER: Boon = { id: "shred", name: "Shredder", text: "", weight: 1 };

/** Up to `count` offers with different cards, each from `deal` (a few tries each, so a small pool cannot loop forever). */
function distinctOffers(count: number, deal: () => Offer): Offer[] {
  const offers: Offer[] = [];
  for (let guard = 0; offers.length < count && guard < 40; guard += 1) {
    const offer = deal();
    if (!offers.some((entry) => entry.catalogId === offer.catalogId)) offers.push(offer);
  }
  return offers;
}

/** `count` different cards to add (the Supply Closet); with `vendingCost`, a vending machine's cards at that HP each. */
export function dealCardOffers(rng: SeededRng, count: number, { vendingCost }: { vendingCost?: number } = {}): Offer[] {
  const offers = distinctOffers(count, () => offerFor({ removed: [] }, REQUISITION, rng));
  return vendingCost === undefined ? offers : offers.map((offer) => ({ ...offer, label: offer.label.replace("Requisition: ", ""), cost: vendingCost }));
}

/** Up to `count` different starter cards to shred (never more than the deck still holds). */
export const dealShredOffers = (kit: Pick<RunKit, "removed">, rng: SeededRng, count: number): Offer[] =>
  distinctOffers(Math.min(count, shreddable(kit).length), () => offerFor(kit, SHREDDER, rng));

/** How far apart the salts of successive rerolls sit, so each reroll of the same offers deals from a fresh generator. */
const REROLL_SALT = 1000;
/** The generator for the offers at `key` (a Ladder stop number, a Story Mode space key) after `times` rerolls. */
export const offerRng = (seed: number, key: string | number, times: number, salt = 0): SeededRng =>
  typeof key === "number" ? stepRng(seed, key, salt + REROLL_SALT * times) : keyedRng(seed, key, salt + REROLL_SALT * times);

/** Whether the kit can pay for an offer (a vending machine never takes your last HP). */
export const canAfford = (kit: Pick<RunKit, "hp">, offer: Offer) => !offer.cost || kit.hp > offer.cost;

/** The kit after taking an offer (its HP cost paid first). The caller checks canAfford. */
export function takeOfferInto<K extends RunKit>(kit: K, offer: Offer): K {
  const next = { ...kit, picks: [...kit.picks, offer.boon], hp: kit.hp - (offer.cost ?? 0) };
  switch (offer.boon) {
    case "requisition": next.added = [...kit.added, offer.catalogId!]; break;
    case "gear-up": next.equipment = [...kit.equipment, offer.catalogId!]; break;
    case "shred": next.removed = [...kit.removed, offer.catalogId!]; break;
    case "vitamins": next.maxHp = kit.maxHp + 3; next.hp = Math.min(next.maxHp, next.hp + 3); break;
    case "nap": next.hp = Math.min(kit.maxHp, next.hp + 8); break;
    case "pep-talk": next.focus = kit.focus + 1; break;
  }
  return next;
}

/** Rerolls the kit can still spend (`fallback` for kits saved before rerolls existed). */
export const rerollsLeft = (kit: Pick<RunKit, "rerolls">, fallback = 0) => Math.max(0, kit.rerolls ?? fallback);
/** Times the offers at `key` were rerolled. */
export const rerollsAt = (kit: Pick<RunKit, "rerolled">, key: string | number) => kit.rerolled?.[String(key)] ?? 0;
/** Spend one reroll on the offers at `key`. Unchanged when none is left. */
export function spendReroll<K extends RunKit>(kit: K, key: string | number, fallback = 0): K {
  const left = rerollsLeft(kit, fallback);
  if (left < 1) return kit;
  return { ...kit, rerolls: left - 1, rerolled: { ...kit.rerolled, [String(key)]: rerollsAt(kit, key) + 1 } };
}
/** One more reroll, never past `max` counting the ones already spent. */
export function grantReroll<K extends RunKit>(kit: K, max: number, fallback = 0): K {
  const spent = Object.values(kit.rerolled ?? {}).reduce((sum, count) => sum + count, 0);
  if (spent + rerollsLeft(kit, fallback) >= max) return kit;
  return { ...kit, rerolls: rerollsLeft(kit, fallback) + 1 };
}

// ---------- Incident effects ----------

export type Effects = { hp?: number; maxHp?: number; focus?: number; spare?: number; card?: "market"; equipment?: "random"; shred?: "starter"; copy?: "added"; gamble?: { chance: number; win: Effects; lose: Effects } };
/** An effect with its cards dealt: what a choice will do, exactly. */
export type Dealt = Omit<Effects, "card" | "equipment" | "shred" | "copy" | "gamble"> & { card?: string; equipment?: string; shred?: string; gamble?: { chance: number; win: Dealt; lose: Dealt } };

const signed = (value: number) => (value > 0 ? `+${value}` : `−${Math.abs(value)}`);
/** What dealt effects do, in words. */
export function describeEffects(effects: Dealt): string {
  const name = cardName;
  const parts = [
    effects.hp ? `${signed(effects.hp)} HP` : "",
    effects.maxHp ? `${signed(effects.maxHp)} Max HP` : "",
    effects.focus ? `+${effects.focus} Focus at the start of each bout` : "",
    effects.spare ? `+${effects.spare} Spare Uniform` : "",
    effects.card ? `Add ${name(effects.card)} to your deck` : "",
    effects.equipment ? `Locker Key: ${name(effects.equipment)}` : "",
    effects.shred ? `Shred one ${name(effects.shred)}` : "",
    effects.gamble ? `${Math.round(effects.gamble.chance * 100)}% chance: ${describeEffects(effects.gamble.win)}. Otherwise: ${describeEffects(effects.gamble.lose)}` : "",
  ].filter(Boolean);
  return parts.length ? parts.join(" · ") : "Nothing happens";
}


/** The kit after dealt effects (a gamble already rolled). An incident can hurt but never knocks you out. */
export function applyEffects<K extends RunKit>(kit: K, effects: Dealt): K {
  const maxHp = Math.max(10, kit.maxHp + (effects.maxHp ?? 0));
  const hp = Math.max(1, Math.min(maxHp, kit.hp + (effects.hp ?? 0)));
  return {
    ...kit, maxHp, hp,
    focus: kit.focus + (effects.focus ?? 0),
    spares: (kit.spares ?? 0) + (effects.spare ?? 0),
    added: effects.card ? [...kit.added, effects.card] : kit.added,
    equipment: effects.equipment ? [...kit.equipment, effects.equipment] : kit.equipment,
    removed: effects.shred ? [...kit.removed, effects.shred] : kit.removed,
  };
}

const NUMERIC_EFFECTS = ["hp", "maxHp", "focus", "spare"] as const;
/**
 * A gamble's roll: its dealt effects merged with the outcome's, every numeric key summed (an HP stake and an HP prize,
 * a Max HP cost and a Max HP prize), and the words for what happened.
 */
export function settleGamble(effects: Dealt, lucky: boolean): { effects: Dealt; outcome: string } {
  if (!effects.gamble) return { effects, outcome: describeEffects(effects) };
  const { gamble, ...rest } = effects;
  const result = lucky ? gamble.win : gamble.lose;
  const summed: Dealt = { ...rest, ...result };
  for (const key of NUMERIC_EFFECTS) if (rest[key] !== undefined || result[key] !== undefined) summed[key] = (rest[key] ?? 0) + (result[key] ?? 0);
  return { effects: summed, outcome: `${lucky ? "It worked" : "It did not work"}: ${describeEffects(result)}.` };
}

// ---------- Bouts ----------

/**
 * File a bout's result into the kit. A win keeps the HP you ended on (at least 1) and patches up a share of what the
 * bout cost; a loss spends a Spare Uniform (back in at half HP, against an opponent who keeps the damage:
 * app/career/spare-uniform.ts) or knocks the run out.
 */
export function afterBout<K extends RunKit>(kit: K, { won, hpAfter }: { won: boolean; hpAfter: number }, rules: { winHealShareOfLost: number }): { kit: K; outcome: "won" | "spare" | "out" } {
  if (!won && (kit.spares ?? 0) > 0) return { kit: { ...kit, spares: (kit.spares ?? 0) - 1, hp: Math.ceil(kit.maxHp / 2) }, outcome: "spare" };
  if (!won) return { kit: { ...kit, hp: 0 }, outcome: "out" };
  const left = Math.max(1, hpAfter);
  // A bout can end above the HP it started with (healing cards): nothing was lost, so nothing is patched up.
  const lost = Math.max(0, kit.hp - left);
  return { kit: { ...kit, hp: Math.min(kit.maxHp, left + Math.ceil(lost * rules.winHealShareOfLost)) }, outcome: "won" };
}

export type SeatPosition = { maxHp: number; hp: number; focus: number; equipment: string[]; deck: string[]; remove: string[]; redeal: true };
/** The kit as an engine position for seat 0, plus one bout's extras (a Witness's Focus, a loaner card). */
export function seatPosition(kit: Pick<RunKit, "hp" | "maxHp" | "focus" | "equipment" | "added" | "removed">, extra: { focus?: number; deck?: string[]; equipment?: string[] } = {}): SeatPosition {
  return {
    maxHp: kit.maxHp, hp: kit.hp, focus: kit.focus + (extra.focus ?? 0),
    equipment: extra.equipment?.length ? [...kit.equipment, ...extra.equipment] : kit.equipment,
    deck: extra.deck?.length ? [...kit.added, ...extra.deck] : kit.added,
    remove: kit.removed, redeal: true,
  };
}

const DIFFICULTY_STEPS = ["student", "certified", "master"];
/** One difficulty above `difficulty`, capped at the top. */
export const stepUp = (difficulty: string, steps = 1) => DIFFICULTY_STEPS[Math.min(DIFFICULTY_STEPS.length - 1, DIFFICULTY_STEPS.indexOf(difficulty) + steps)];
