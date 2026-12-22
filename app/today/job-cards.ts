// The cards a Job Board contract names (cut-over M12): the Second Printing's, by catalog ID, from the card index
// (app/cards/card-index.ts). Fighters are shared by both printings and keep their names. Framework-free, so Node tests
// read it.
import { FIGHTER_CARDS } from "../cards/card-index.ts";
import { SECOND_PRINTING_RUNTIME_CARDS } from "../cards/runtime-card-index.ts";

const NAMES = new Map<string, string>([...FIGHTER_CARDS, ...SECOND_PRINTING_RUNTIME_CARDS].map((card) => [card.catalogId, card.name]));

/** A card's name as the Job Board deals it (the Second Printing card of that catalog ID, or the fighter), else the ID. */
export const jobCardName = (catalogId: string) => NAMES.get(catalogId) ?? catalogId;
