import type { SessionSetup } from "../mat/engine-session.ts";
import { readSavedMatch, storedDuelToResume } from "../mat/saved-match.ts";
import { launch } from "../play/launch.ts";
import { savedDuelEvent, type LaunchRequest } from "../play/launch-queue.ts";
import { navigate } from "../shell/routing.ts";
import { activityHandoff, eventLabel } from "../result/match-events.ts";

type Event = NonNullable<SessionSetup["event"]>;

export const activityIsSaved = (event: Event) => activityHandoff(event, savedDuelEvent(), storedDuelToResume()) === "resume";

export type ActivityHandoffOptions = {
  replaceConfirmed?: boolean;
  fighterName?: string;
  /** Restart or take a newer cut of this exact bout. A different saved bout still requires confirmation. */
  resumeSaved?: boolean;
  /** Save or release the mode's own state after approval and before the mat opens. */
  beforeOpen?: () => boolean | void;
};

/** Cancel keeps the old match and leaves the event brief open. This reads the slot at the time the launch is queued. */
export function openActivityBout(request: LaunchRequest & { event: Event }, { replaceConfirmed, fighterName, resumeSaved = true, beforeOpen }: ActivityHandoffOptions = {}) {
  const choice = activityHandoff(request.event, savedDuelEvent(), storedDuelToResume());
  if (choice === "replace" && !replaceConfirmed) {
    const kept = readSavedMatch();
    const name = request.event.context?.title ?? eventLabel(request.event.kind) ?? "this event";
    const fighter = fighterName ? ` as ${fighterName}` : "";
    if (!window.confirm(`Start ${name}${fighter} and replace ${kept ? `the saved ${kept.label} match` : "the match saved on the mat"}? Cancel to keep the saved match.`)) return false;
  }
  if (beforeOpen?.() === false) return false;
  if (choice === "resume" && resumeSaved) navigate({ page: "playtest" });
  else launch(request);
  return true;
}
