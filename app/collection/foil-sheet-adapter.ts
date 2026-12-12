// The Foil Sheet adapter (docs/collection-packs-plan.md, section 7). Foil Sheets belong to the platform team's foil
// economy (docs/progression.md): a wallet resource, one Sheet draws one foil from one pool (engine/economy/collection.mjs
// drawFoil, spent at the Collection's foil desk, app/collection/foil-draw.tsx). The collection workstream only pays Sheets (series
// rewards, the Supply Cabinet) and shows the count, so everything it needs goes through this one door.
import { economy, type CareerState } from "../career/career.ts";
import { plural } from "../career/career-labels.ts";

/** The wallet kind the platform team's economy keeps Foil Sheets under. */
export const FOIL_SHEET: string = economy.foilCurrency ?? (economy as unknown as { FOIL_SHEET: string }).FOIL_SHEET;

/** Foil Sheets this career holds. */
export const foilSheets = (state: CareerState | null) => state?.wallet[FOIL_SHEET] ?? 0;

/** "2 Foil Sheets". */
export const foilSheetLabel = (count: number) => plural(count, "Foil Sheet");
