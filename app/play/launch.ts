// One way to start a special match from any page: queue the request for the #play mat, then go there. The mat takes
// the request once on arrival (app/play/launch-queue.ts). The request's `event` names the mode; this module knows no
// mode, no rule and no card.
//
// Adopt where the shape is equal (Simple Design rule 4; Clean Code sweep lanes 41-46, one folder at a time): every
// launcher that ends `queueLaunch(request); navigate({ page: "playtest" })`:
// - app/learn/kata-launch.ts, app/ladder/ladder-launch.ts, app/story/story-launch.ts (launchSagaBout, takeOverSagaBout)
// - app/today/daily-launch.ts and app/learn/orientation-launch.ts, inside their `withMatchTable` callback
//   (the table still has to load first; only the last two lines become `launch(request)`)
// Not a launcher: app/play/launch-queue.ts is the queue itself; this module sits on top of it.
import { queueLaunch, type LaunchRequest } from "./launch-queue.ts";
import { navigate } from "../shell/routing.ts";

/** Where a launched match is played. */
export const MAT_ROUTE = { page: "playtest" } as const;

/** Queue this exact match for the #play mat and go there. */
export function launch(request: LaunchRequest): void {
  queueLaunch(request);
  navigate(MAT_ROUTE);
}
