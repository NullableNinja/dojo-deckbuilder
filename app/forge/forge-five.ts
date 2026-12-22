// The Forge Five: the player's favourite forged cards, added to the Market in their own matches against the computer
// (Quick Duel and the other Play formats, career matches, Personnel sparring, Story Mode chapters and the Corporate Ladder; Story Mode runs sit them out for now).
// Either side may buy them at the Forge's price, and those matches pay as usual. Shared and competitive tables never
// get them. Which activities do is data (content/card-forge.json `forgeFive`), and so is how many slots the player has:
// slot 1 from the start and more as Clearance Level rewards (content/packs.json `forge-slot`). The binder may hold any
// number of designs; only the open slots play. Pure, apart from `currentForgeFive`, which reads this device.
import menuJson from "../../content/card-forge.json" with { type: "json" };
import { marketRules } from "../../engine/custom-cards.mjs";
import { careerStore, economy, type CareerState } from "../career/career.ts";
import { playsSecondPrintingPack } from "../play/editions.ts";
import { activeFive, fiveEntries, entrySpec, readBinderFrom, type Binder } from "./forge-binder.ts";
import { saveStorage } from "../platform/save-store.ts";
import type { ForgeDesign } from "./card-forge.ts";
import { forgeReadiness } from "./forge-readiness.ts";
import { softFailure } from "../platform/soft-failure.ts";

/** `playsIn`: where the player's upgrades play, in the one sentence every screen shows. */
type ForgePolicy = { activities: string[]; excluded: string[]; playsIn: string };
export const FORGE_FIVE_POLICY = (menuJson as unknown as { forgeFive: ForgePolicy }).forgeFive;
export const FORGE_MARKET = marketRules(menuJson) as { copiesEach: number; openingRow: number; maxCards: number };

type ForgeSpec = ReturnType<typeof entrySpec>;
/** What a match may bring: the specs of the Forge Five in their open slots, and the player's Play switch. */
export type ForgeFiveHand = { specs: ForgeSpec[]; on: boolean };
const NO_FORGE_FIVE: ForgeFiveHand = { specs: [], on: false };

// ---------- Slots ----------

export type ForgeSlots = {
  /** Slots this player has opened (at least the first; never more than the Market takes). */
  open: number;
  /** Slots the level track can ever open. */
  total: number;
  /** The next slot and the Clearance Level that opens it, or null once every slot is open. */
  next: { slot: number; level: number } | null;
  /** The Clearance Level each slot opens at, in slot order. */
  levels: number[];
};

/** The Forge Five slots for a career (null: no career on this device, so Level 1's). */
export function forgeSlots(state: CareerState | null): ForgeSlots {
  const levels = economy.forgeSlotLevels.slice(0, FORGE_MARKET.maxCards);
  const open = Math.min(levels.length, Math.max(1, economy.forgeSlotsOpen(state)));
  return { open, total: levels.length, next: open < levels.length ? { slot: open + 1, level: levels[open] } : null, levels };
}

/** "Forge slots 1 of 1": slots filled of slots open, for the Forge, the dock and the Play setup. */
export const slotsLine = (filled: number, slots: ForgeSlots) => `Forge slots ${Math.min(filled, slots.open)} of ${slots.open}`;
/** "Slot 2 at Clearance Level 5", or null when every slot is open. */
export const nextSlotLine = (slots: ForgeSlots) => slots.next ? `Slot ${slots.next.slot} at Clearance Level ${slots.next.level}` : null;

// ---------- Which matches get them ----------

/**
 * The Forge Five a binder puts on a table: the open slots' designs that are ready (app/forge/forge-readiness.ts), as engine
 * specs (catalog ID FORGE-<uid>). A design that is not ready sits out; its binder card says why.
 */
export function forgeFiveHand(binder: Binder, slots: ForgeSlots): ForgeFiveHand {
  return { specs: fiveEntries(binder, slots.open).filter((entry) => forgeReadiness(entry.design, entry.uid).ready).map(entrySpec), on: binder.fiveOn };
}

/**
 * Why the Forge Five sit out a match, or null when they play. "printing": the table is not dealt by the Second Printing
 * engine, the only one that plays forged cards (as effect programs); every match deals it, so this is a guard only.
 */
type SitOut = "excluded" | "off" | "empty" | "printing" | null;

export function forgeFiveSitsOut(activity: string, table: { printing?: unknown }, hand: ForgeFiveHand, mode = "quick-duel"): SitOut {
  if (!FORGE_FIVE_POLICY.activities.includes(activity) || FORGE_FIVE_POLICY.excluded.includes(activity)) return "excluded";
  if (!hand.on) return "off";
  if (!hand.specs.length) return "empty";
  if (!playsSecondPrintingPack({ table, mode })) return "printing";
  return null;
}

/**
 * The table with the Forge Five in its Market: their specs as `customCards`, placed in the Market. Unchanged when they
 * sit out (an excluded activity, the switch off, nothing starred, a table the Second Printing does not deal). Run it
 * after the printing is decided (app/result/match-edition.ts): the table plays each forged card as its effect program.
 */
export function withForgeFive<T extends object>(activity: string, table: T, hand: ForgeFiveHand, mode = "quick-duel"): T {
  if (forgeFiveSitsOut(activity, table as T & { printing?: unknown }, hand, mode)) return table;
  return { ...table, customCards: hand.specs.slice(0, FORGE_MARKET.maxCards), customCardPlacement: "market" };
}

/**
 * The Play mat's table for a new match: the player's own match (no event) adds the Forge Five; an event launch (the
 * Daily Bout, Orientation Day, the Fundamentals, a puzzle) and a resumed match never do.
 */
export function withForgeFiveOnMat<T extends object>(table: T, start: { event?: unknown; mode?: string } | "resume", hand: ForgeFiveHand): T {
  if (start === "resume" || start.event) return table;
  return withForgeFive("play", table, hand, start.mode ?? "quick-duel");
}

/** The Forge Five on this device right now: the binder's open slots and the Play switch. Never throws. */
export function currentForgeFive(): ForgeFiveHand {
  try { return forgeFiveHand(readBinderFrom(saveStorage), forgeSlots(careerStore.get().state)); }
  catch (error) { softFailure("forge: Forge Five hand", error); return NO_FORGE_FIVE; }
}


// ---------- What the Forge says before you save ----------

/** The Market line under Save: brass when the card joins your Market, ink when it stays on the test bench, ember to fix. */
type MarketLine = { text: string; tone: "brass" | "ink" | "fix" };

/**
 * What saving this design means for the player's Market, said before they save: whether it can join (and how many
 * Forge slots are used), the slot it holds once starred, or what to fix first. `uid` is the binder design the desk
 * saves over (null for a new card).
 */
export function marketLine(design: ForgeDesign, uid: string | null, binder: Binder, slots: ForgeSlots): MarketLine {
  const readiness = forgeReadiness(design, uid ?? 1);
  if (!readiness.ready) return { text: `Fix this first: ${readiness.reasons[0]}`, tone: "fix" };
  const five = activeFive(binder, slots.open);
  const slot = uid ? five.indexOf(uid) : -1;
  const off = binder.fiveOn ? "" : " (switched off in Play)";
  if (slot >= 0) return { text: `In your Market: Forge Five slot ${slot + 1}${off}`, tone: "brass" };
  const swap = five.length >= slots.open ? " in place of a starred card" : "";
  return { text: `This card can join your Market${swap} (${five.length} of ${slots.open} Forge ${slots.open === 1 ? "slot" : "slots"} used)${off}`, tone: "brass" };
}

// ---------- After the match ----------

/** The catalog IDs of the forged cards on a table (engine/custom-cards.mjs): they have no card stamps or favourites. */
export { forgedCardIds } from "./forge-table-ids.ts";

/** Whether a table carried forged cards in its Market (the Forge Five), rather than in a deck (the Forge's test bench). */
export const marketForged = (table: { customCards?: unknown[]; customCardPlacement?: string } | null | undefined) => Boolean(table?.customCards?.length) && table?.customCardPlacement === "market";
