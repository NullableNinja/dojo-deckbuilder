// The Field Data file (scripts/measure/field-data.mjs): framework-free, so the Forge's sparring report and Node tests read the
// same numbers as the Dossier. It measures the cards matches deal: the Second Printing's.
import secondPrinting from "../data/field-data-second-printing.json" with { type: "json" };
import type { Edition } from "../play/editions.ts";

type FieldEntry = { offered: number; bought: number; buyRate: number; winRate: number; avgRound: number; played: number; damagePerPlay: number; preventedPerPlay: number; bestWith: { fighter: string; games: number; winRate: number } | null; pairedWith: string | null };
type FieldData = { generated: { games: number; note: string; printing?: Edition }; cards: Record<string, FieldEntry> };

export const FIELD_DATA = secondPrinting as FieldData;
/** A card's field data (by its catalog ID or collection key), or undefined when it has too few buyers. */
export const fieldEntry = (catalogId: string): FieldEntry | undefined => FIELD_DATA.cards[catalogId.replace(/^SP:/, "")];
