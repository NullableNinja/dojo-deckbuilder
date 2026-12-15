// One way to start a special match from any page: queue the request for the #play mat, then go there. The mat takes
// the request once on arrival (app/play/launch-queue.ts). The request's `event` names the mode; this module knows no
// mode, no rule and no card.
//
// Event launches that persist to the shared mat use openActivityBout (app/today/event-handoff.ts) to ask about a
// saved match first. Kata and the Forge's draft tryout play on their own temporary mats.
import { queueLaunch, type LaunchRequest } from "./launch-queue.ts";
import { navigate } from "../shell/routing.ts";

/** Where a launched match is played. */
export const MAT_ROUTE = { page: "playtest" } as const;

/** Queue this exact match for the #play mat and go there. */
export function launch(request: LaunchRequest): void {
  queueLaunch(request);
  navigate(MAT_ROUTE);
}
