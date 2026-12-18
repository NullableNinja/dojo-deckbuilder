// A card as the session deals it, for the mat's exchange receipt, fight log, commentary and notices
// (docs/second-printing-bosses-plan.md, step 3e). An older catalog reused catalog IDs for different cards
// (DDB-BDF-CORE-001 was Cranium Fortress there and is Hard-Hat Complaint Box now), so a card is looked up in the data the
// session deals and nowhere else; a fighter the game data does not hold is read from the fighter roster.
// Framework-free, so Node tests read it.
import { clashCardByCatalogId, type EngineCard } from "./clash-engine.ts";

type NamedCard = { catalogId: string; name: string };
/** What the lookup reads from a game: the data it deals, the Location in play and the Market. */
export type CardNameSource = { data?: { edition?: string; byId?: Map<string, EngineCard> }; currentLocation?: NamedCard | null; market?: NamedCard[] };

/** Fighters and Boss Profiles keep one roster: their cards are the same whatever a session deals. */
const isRosterCard = (card: EngineCard) => card.cardType === "Character" || card.subtype === "Boss Profile";
const rosterCard = (catalogId: string) => { const card = clashCardByCatalogId(catalogId); return card && isRosterCard(card) ? card : undefined; };

/** The name of a card on the table (the Location in play or the Market), or null. */
export const tableCardName = (game: CardNameSource, catalogId: string) => [game.currentLocation, ...(game.market ?? [])].find((card) => card?.catalogId === catalogId)?.name ?? null;

/** A card anywhere in the session's catalog, from the data the session deals (a fighter from the roster), or null. */
export function sessionCard(game: CardNameSource, catalogId: unknown): EngineCard | null {
  if (typeof catalogId !== "string") return null;
  return game.data?.byId?.get(catalogId) ?? rosterCard(catalogId) ?? null;
}

/** The printed name of a card anywhere in the session's catalog (commentary names cards that have left the table). */
export const sessionCardName = (game: CardNameSource, catalogId: string): string => sessionCard(game, catalogId)?.name ?? tableCardName(game, catalogId) ?? "a card";

/** What a scene reveal says about the scene it replaces: at the opening nothing; on a change the replaced Location's
 *  name, read from the session's catalog because it has already left the table (null only if the catalog lacks it). */
export const sceneChangeOf = (game: CardNameSource, previousId: string | null) =>
  previousId === null ? { opening: true, leaving: null } : { opening: false, leaving: sessionCard(game, previousId)?.name ?? null };
