// "Play again" on an event match (app/play/play-setup.tsx rematch). Tiny on purpose: Play's setup imports it without
// loading the mat or the engine.
import type { MatLaunch } from "./mat-session.ts";

/**
 * The same event as a new launch object, without the finished bout it came from. A new object deals a new bout (the mat
 * keeps one seed per launch object, app/mat/mat-session.ts launchSeed); a launch with its own seed keeps it.
 */
export function rematchLaunch(start: MatLaunch): MatLaunch {
  return { ...start, restore: undefined, resultOnly: undefined };
}
