// Retired matches (Second Printing cut-over M12): the First Printing is gone from the game, with no archive (lead
// decision, owner's go-ahead). A stored match (a replay, a postcard, a save in progress, a binder or archive entry) whose
// setup was not dealt by the Second Printing engine does not load anywhere; every place that would open one shows the
// one message below instead, with a way to take the entry out where the place holds one.
// The printing is read from the setup's own stamp (app/play/editions.ts), never from the cards it names.
import { editionOf, playsSecondPrintingPack } from "./editions.ts";

/** The one thing a player is told about a retired match, wherever they find it. */
export const RETIRED_MATCH_MESSAGE = "This match was played with retired cards and can't be replayed.";
/** A saved match this build can't open (its setup is one the engine refuses, or its moves no longer replay). */
export const UNREADABLE_MATCH_MESSAGE = "This match can't be read, so it can't be played on. Your career and progress are safe.";

type SetupLike = Parameters<typeof editionOf>[0];

/**
 * Whether a saved setup belongs to the retired First Printing: its stamp (or, unstamped, its table) says First
 * Printing, or the Second Printing engine would not play it (the Test Arena, a v1.7 module-preview table). A setup
 * with no table stamp at all predates editions and was First Printing (`LEGACY_EDITION`).
 */
export function isRetiredSetup(setup: SetupLike | null | undefined): boolean {
  if (!setup || typeof setup !== "object") return false;
  return editionOf(setup) !== "second-printing" || !playsSecondPrintingPack(setup);
}

/** Whether a stored save (setup + decisions) is a retired match. A save without a setup is broken, not retired. */
export const isRetiredSave = (saved: { setup?: SetupLike | null } | null | undefined): boolean => isRetiredSetup(saved?.setup);
