// A Second Printing card's Technique Breakdown in the Dossier (app/cards/card-inspector.tsx `effectEntry`): the card's own
// effect program, never a record looked up by catalog ID in another printing's registry (IDs repeat across printings).
// The Card Library, the pack opening and the game mat all hand the Dossier this one shape, so a card reads the same
// wherever it is opened. Pure: Node tests read it.
import type { CardEffectEntry } from "./card-inspector";

/** Where the programs come from, written under the breakdown. */
export const PROGRAM_SOURCE = "editions/second-printing/effects.json";
/** The revision line under the breakdown once the programs are in hand. */
export const PROGRAM_REVISION = "Current rules";

/** One program operation, as content/editions/second-printing/effects.json writes it. */
export type ProgramOp = Record<string, unknown> & { trigger?: string; action?: string };
type ProgramEntry = CardEffectEntry;

/** The Dossier's entry for a card and its program (an empty breakdown while the program is not in hand). The Dossier
 * reads a program operation as a structured effect: its trigger, action, target and duration. */
export const programEntry = (name: string, program: readonly ProgramOp[] | null | undefined): ProgramEntry => ({ name, effects: [...(program ?? [])] as ProgramEntry["effects"] });

/** The slice of a Second Printing game the mat reads: its programs by catalog ID (engine/game.mjs). */
export type ProgramSource = { data?: { secondPrinting?: { programs?: ReadonlyMap<string, readonly ProgramOp[]> } } };

/**
 * The entry the game mat hands the Dossier for a card on the table: the program the session's own engine runs for it.
 * Undefined for a card the engine runs no program for (a fighter, a canonical starter, a First Printing table), which
 * keeps the Dossier's own text.
 */
export function sessionProgramEntry(game: ProgramSource, card: { catalogId: string; name: string }): ProgramEntry | undefined {
  const program = game.data?.secondPrinting?.programs?.get(card.catalogId);
  return program ? programEntry(card.name, program) : undefined;
}
