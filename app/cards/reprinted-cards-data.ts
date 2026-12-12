// "Your cards were reprinted": the bookkeeping behind the one-time note (app/cards/reprinted-cards.tsx). The collection
// migration (engine/economy/collection.mjs migrateToOneCollection) moved every card a player held to its current version under
// the same catalog number; some of those cards now carry new names. This lists the renamed cards the player owns and
// keeps the note's seen-state. Names come only from content/editions/second-printing/reprints.json, frozen at the
// cut-over, so the note still reads after the older card data is gone. Framework-free, so Node tests it.
import reprintsJson from "../../content/editions/second-printing/reprints.json" with { type: "json" };
import { CAREER_BEFORE_ONE_COLLECTION_KEY, economy, type CareerState } from "../career/career.ts";

import { reprintsSeenRecord, type ReprintRecord } from "./reprinted-cards-gate.ts";
/** The collection key prefix of the current cards: a catalog ID owned now is held as `SP:<catalogId>`. */
export const CURRENT_KEY_PREFIX = "SP:";

export type Rename = { from: string; to: string };
export type ReprintedCard = { catalogId: string; from: string; to: string };

/** Every renamed card, by catalog ID. */
export const RENAMES: Readonly<Record<string, Rename>> = (reprintsJson as { cards: Record<string, Rename> }).cards;

const byNewName = (a: ReprintedCard, b: ReprintedCard) => a.to.localeCompare(b.to, "en", { sensitivity: "base" }) || a.catalogId.localeCompare(b.catalogId);

/** The renamed cards among these collection keys, sorted by new name. */
export function reprintedAmong(owned: ReadonlySet<string>, renames: Readonly<Record<string, Rename>> = RENAMES): ReprintedCard[] {
  return Object.entries(renames)
    .filter(([catalogId]) => owned.has(`${CURRENT_KEY_PREFIX}${catalogId}`))
    .map(([catalogId, { from, to }]) => ({ catalogId, from, to }))
    .sort(byNewName);
}

/** The renamed cards this career owns, sorted by new name. */
export const reprintedOwned = (state: CareerState): ReprintedCard[] => reprintedAmong(economy.ownedCards(state));

// The seen-state record lives with the light gate (app/cards/reprinted-cards-gate.ts) that Home's shell imports.
export { REPRINTS_SEEN_RECORD, reprintsSeenRecord, type ReprintRecord } from "./reprinted-cards-gate.ts";
export const REPRINTS_SEEN_KEY = reprintsSeenRecord.key;

export const parseReprintRecord = (text: string | null): ReprintRecord | null => reprintsSeenRecord.fromText(text);

/** The note has been read. */
export const SEEN: ReprintRecord = { seen: true };

/**
 * Who the note is for. A brand-new career owns renamed cards too (every recruit's standard cards are the current ones),
 * but its player never knew the old names. So the note is owed only to a career this device moved to one collection
 * (`migratedHere`: the career store kept the career as it was before, app/career/career.ts CAREER_BEFORE_ONE_COLLECTION_KEY),
 * and only until it has been read here or on another device (the record travels with the save).
 */
export const noteOwed = (record: ReprintRecord | null, owned: number, migratedHere: boolean) => owned > 0 && migratedHere && !record?.seen;

/** Whether this device moved a stored career to one collection (the career store keeps the career as it was before). */
export function migratedHere(storage: Pick<Storage, "getItem"> | null): boolean {
  try { return Boolean(storage?.getItem(CAREER_BEFORE_ONE_COLLECTION_KEY)); } catch { /* storage blocked or the record unreadable: use the fallback */ return false; }
}

/** Whether the Collection offers "Reprinted cards (N)": to a player the note was for, whichever device showed it. */
export const listOffered = (record: ReprintRecord | null, owned: number, migratedHere: boolean) => owned > 0 && (migratedHere || Boolean(record?.seen));

/**
 * Whether the note may open now: on Home, in view, with nothing holding the shell (app/shell/shell-busy.ts), and only once
 * the unlock reveal has nothing left to show (`revealsOwed` is null while its record is unread). The reveal wins.
 */
export const noteMayStart = (facts: { onHome: boolean; visible: boolean; busy: string | null; revealsOwed: number | null }) =>
  facts.onHome && facts.visible && facts.busy === null && facts.revealsOwed === 0;
