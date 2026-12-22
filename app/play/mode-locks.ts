// When a link's mode opens (row 16 of docs/qa/new-player-30min.md): the words every locked link uses and the level a
// route opens at for one player. The rule only; app/play/mode-link.tsx draws the links. Read from the career's mode
// access (app/play/mode-gate.tsx modeAccessFor), so every mode follows the same rule and none is named here.
import type { ModeAccess } from "./mode-unlocks";
import type { SiteRoute } from "../shell/routing";

/** A player's access to the mode behind a route (null when no mode gates the route). */
export type RouteAccess = { forRoute: (route: SiteRoute) => ModeAccess | null };

/** When a locked mode opens, in the words every locked link uses. */
export const opensAtWords = (level: number) => `Opens at Clearance Level ${level}`;

/** The Clearance Level that opens `route` for this player, or null when it is open (or no mode gates it). */
export function opensAt(access: RouteAccess, route: SiteRoute): number | null {
  const mode = access.forRoute(route);
  return mode && !mode.open ? mode.level : null;
}
