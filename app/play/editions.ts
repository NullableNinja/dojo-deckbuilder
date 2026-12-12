// Editions (docs/second-printing-plan.md): the printing a session was dealt in. New matches deal one printing, the
// Second Printing (cut-over M12; app/play/edition-policy.ts decides, never here). The First Printing stays a value only so
// older saves, invites and tables can still be classified (editionOf): app/play/retired-match.ts refuses them.
// An edition is a data and rules switch recorded in the session setup, so saves, replays, postcards and shared events
// always rebuild the same game. There is no printing pick any more; the old pick record (paper-fu-edition-v1) is
// shipped in the save manifest but no longer read.
import { STANDARD_EXPERIMENTS } from "./standard-features.ts";
import { secondPrintingEngineRuns } from "../../engine/table-modes.mjs";

export type Edition = "first-printing" | "second-printing";
/** The printing of a save, invite or table that carries no label: everything before editions was First Printing. */
export const LEGACY_EDITION: Edition = "first-printing";
/** The card pack a Second Printing table names (`table.printing`). */
export const SECOND_PRINTING_PACK = "combat-v3";

export const isEdition = (value: unknown): value is Edition => value === "first-printing" || value === "second-printing";

type Table = { experiments?: { modules: string[]; exclude?: string[] }; printing?: string } & Record<string, unknown>;

/**
 * A table for this edition: the same options, with any v1.7 modules removed. A Second Printing table names its card
 * pack (`printing: "combat-v3"`), which the Second Printing engine plays. A page that wants a module on purpose (the
 * Card Forge's status layer) adds it after this call.
 */
export function withEdition<T extends Table>(table: T, edition: Edition): T {
  const { experiments: _drop, printing: _printing, ...rest } = table;
  return (edition === "second-printing" ? { ...rest, printing: SECOND_PRINTING_PACK } : rest) as T;
}

type SetupLike = { edition?: unknown; mode?: string; variant?: unknown; table?: { experiments?: { modules?: string[] }; printing?: unknown } | null };

/**
 * Whether a setup is played by the Second Printing engine: its pack at a mode that engine can play
 * (engine/table-modes.mjs). The engine's own list, not the edition policy: a saved session keeps replaying on
 * the engine it was played on even if the policy later stops dealing its mode.
 */
export const playsSecondPrintingPack = (setup: SetupLike) => setup.table?.printing === SECOND_PRINTING_PACK && secondPrintingEngineRuns(setup.mode ?? "quick-duel") && !setup.variant;

/**
 * The edition a setup was played in. A stamped label wins (older module-preview saves keep theirs). Unlabelled: the
 * Second Printing pack at a mode its engine runs, or (older saves) a table with the whole v1.7 module set on, was
 * Second Printing; anything else, including a First Printing table with one module (the Card Forge), is First Printing.
 */
export function editionOf(setup: SetupLike): Edition {
  if (isEdition(setup.edition)) return setup.edition;
  if (playsSecondPrintingPack(setup)) return "second-printing";
  const modules = new Set(setup.table?.experiments?.modules ?? []);
  return modules.size && STANDARD_EXPERIMENTS.modules.every((id) => modules.has(id)) ? "second-printing" : LEGACY_EDITION;
}
