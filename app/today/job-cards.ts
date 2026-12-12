// The cards a Job Board contract deals and names (cut-over M12): the Second Printing's, by catalog ID, from the card
// index (app/cards/card-index.ts). Fighters are shared by both printings and keep their names. Framework-free, so Node tests
// read it.
import seriesJson from "../../content/editions/second-printing/series.json" with { type: "json" };
import { FIGHTER_CARDS, SECOND_PRINTING_COLLECTIBLE, SECOND_PRINTING_RUNTIME_CARDS } from "../cards/card-index.ts";

const NAMES = new Map<string, string>([...FIGHTER_CARDS, ...SECOND_PRINTING_RUNTIME_CARDS].map((card) => [card.catalogId, card.name]));
const RUNS = new Set(SECOND_PRINTING_RUNTIME_CARDS.map((card) => card.catalogId));
/** The decks a field kit draws from: the Market's (a kit never carries a Location, a Combo or a Boss piece). */
const KIT_DECKS = new Set(["Technique Deck", "Item Deck"]);
const DECK_OF = new Map(SECOND_PRINTING_COLLECTIBLE.map((card) => [card.catalogId, card.deck]));

/** A card's name as the Job Board deals it (the Second Printing card of that catalog ID, or the fighter), else the ID. */
export const jobCardName = (catalogId: string) => NAMES.get(catalogId) ?? catalogId;

type Series = { id: string; name: string; cards: { catalogId: string }[] };
/** The booster series a field kit is torn from: each Second Printing series, its Market cards that run, as catalog IDs. */
export const KIT_SERIES = (seriesJson as unknown as { series: Series[] }).series.map((series) => ({
  id: series.id, name: series.name,
  cards: series.cards.filter((card) => KIT_DECKS.has(DECK_OF.get(card.catalogId) ?? "")).map((card) => card.catalogId.replace(/^SP:/, "")).filter((id) => RUNS.has(id)),
})).filter((series) => series.cards.length >= 3);
