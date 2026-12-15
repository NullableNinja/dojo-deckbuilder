import { fighterShortName } from "../play/fighter-roster.ts";
import type { SessionSetup } from "../mat/engine-session.ts";
import { readSavedMatch, storedDuelToResume } from "../mat/saved-match.ts";
import { launch } from "../play/launch.ts";
import { savedDuelEvent, type LaunchRequest } from "../play/launch-queue.ts";
import { navigate } from "../shell/routing.ts";
import { activityHandoff } from "../result/match-events.ts";

type Event = NonNullable<SessionSetup["event"]>;

export const activityIsSaved = (event: Event) => activityHandoff(event, savedDuelEvent(), storedDuelToResume()) === "resume";

/** Cancel keeps the old match and leaves the event brief open. This reads the slot at the time the launch is queued. */
export function openActivityBout(request: LaunchRequest & { event: Event }, replaceConfirmed = false) {
  const choice = activityHandoff(request.event, savedDuelEvent(), storedDuelToResume());
  if (choice === "resume") { navigate({ page: "playtest" }); return; }
  if (choice === "replace" && !replaceConfirmed) {
    const kept = readSavedMatch();
    const name = request.event.context?.title ?? "this event";
    const fighter = request.event.kind === "contract" ? ` as ${fighterShortName(request.fighterId)}` : "";
    if (!window.confirm(`Start ${name}${fighter} and replace ${kept ? `the saved ${kept.label} match` : "the match saved on the mat"}? Cancel to keep the saved match.`)) return;
  }
  launch(request);
}
