// Reading a pulled card (docs/collection-packs-plan.md, section 3; decision 255's reveal). In the pack opening a
// face-down card flips when tapped; a face-up card opens the Dossier (app/cards/card-inspector.tsx) for that card, in the
// printing it was pulled in and as a foil when it came foil. Reading never changes the reveal: the cards that are up
// stay up, nothing turns again, and closing puts focus back on the card that was read. Pure, so tests can drive it.
import { economy } from "../career/career.ts";
import type { Edition } from "../play/editions";

/** The face-up cards (by their place in the reveal) and the card being read, if any. */
type RevealView = { faceUp: ReadonlySet<number>; reading: number | null };
/** What a tap on a card in the reveal does: flip a face-down card, or open the Dossier for a face-up one. */
type RevealTap = { kind: "flip"; index: number } | { kind: "read"; index: number };
/** The card the Dossier opens: its collection key, its printing, its catalog id in that printing, and its finish. */
export type ReadTarget = { key: string; printing: Edition; catalogId: string; foil: boolean };

const SECOND_PREFIX = economy.packs.secondPrinting.keyPrefix;

/** A tap (or Enter/Space) on the card at `index`. A face-down card is flipped; a face-up card is read. */
export function tapRevealCard(view: RevealView, index: number): { view: RevealView; tap: RevealTap } {
  if (!view.faceUp.has(index)) return { view, tap: { kind: "flip", index } };
  return { view: { ...view, reading: index }, tap: { kind: "read", index } };
}

/** Close the Dossier: the face-up cards are untouched and focus goes back to the card that was read. */
export function closeReading(view: RevealView): { view: RevealView; focus: number | null } {
  return { view: { ...view, reading: null }, focus: view.reading };
}

/**
 * Who answers a key in the pack opening. The Dossier does once it is on screen. Until then (its card data is still
 * loading) the ceremony keeps its focus trap, and Escape cancels the read instead of closing the pack opening.
 */
export function ceremonyKey(key: string, reading: number | null, dossierShown: boolean): "dossier" | "cancel-read" | "close" | "trap" | "none" {
  if (reading !== null && dossierShown) return "dossier";
  if (key === "Escape") return reading === null ? "close" : "cancel-read";
  return key === "Tab" ? "trap" : "none";
}

/** The Dossier's card data: still loading, ready, or unavailable (the load failed, or the card has no proof record). */
export function proofStatus({ wanted, loaded, failed, found }: { wanted: boolean; loaded: boolean; failed: boolean; found: boolean }): "loading" | "ready" | "unavailable" {
  if (!wanted || failed) return "unavailable";
  if (!loaded) return "loading";
  return found ? "ready" : "unavailable";
}

/** Page the Dossier to the face-up card before or after the one being read (in reveal order), if there is one. */
export function readingNeighbours(view: RevealView, count: number): { previous: number | null; next: number | null } {
  if (view.reading === null) return { previous: null, next: null };
  const up = Array.from({ length: count }, (_, index) => index).filter((index) => view.faceUp.has(index));
  const at = up.indexOf(view.reading);
  return { previous: at > 0 ? up[at - 1] : null, next: at >= 0 && at < up.length - 1 ? up[at + 1] : null };
}

/** The collection key of a card in a printing: a Second Printing card is filed as `SP:<id>`. */
export const collectionKey = (catalogId: string, printing: Edition) => printing === "second-printing" && !catalogId.startsWith(SECOND_PREFIX) ? `${SECOND_PREFIX}${catalogId}` : catalogId;

/** Which card, printing and finish the Dossier shows for a pulled card, from its collection key. */
export function readTarget(key: string, foil: boolean): ReadTarget {
  const second = key.startsWith(SECOND_PREFIX);
  return { key, printing: second ? "second-printing" : "first-printing", catalogId: second ? key.slice(SECOND_PREFIX.length) : key, foil };
}
