// Where keyboard focus goes when the corridor's phase changes on the stage (app/ladder/ladder-corridor.tsx). Keeping a 3
// or 4 swaps the keep tray for a corridor event without moving the run to a new stop, so the stage's own focus rule
// (app/ladder/ladder-run-view.tsx useStageFocus) does not run; the focused Keep button is gone. Pure, so Node tests it.

export type CorridorPhase = "keep" | "gamble" | null;

/**
 * The gamble's heading takes focus only when the player has just drawn it by hand (keep → gamble while the panel was
 * on screen). Autopilot never has focus stolen, and arriving on a gamble (a reload, a new stop) is the stage's call.
 */
export const focusGambleHeading = (previous: CorridorPhase, next: CorridorPhase, autopilot: boolean) =>
  previous === "keep" && next === "gamble" && !autopilot;
