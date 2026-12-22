// Fight a Ladder bout yourself: the run's bout, set up as the engine plays it, launched on the mat.
import { BOUT_MODE, boutSetup, fieldRunIsCurrent, type FieldRun } from "./ladder-run";
import { OFFERS_AUTO } from "../play/launch-queue";
import type { SavedSession, TableOptions } from "../mat/engine-session";
import { navigate } from "../shell/routing";
import { activityIsSaved, openActivityBout } from "../today/event-handoff";

function ladderRequest(run: FieldRun, table: TableOptions) {
  const { fighterId, opponentId, seed, difficulty, event, position } = boutSetup(run);
  return { mode: BOUT_MODE, fighterId, opponentId, seed, difficulty, event, position, table, auto: OFFERS_AUTO } as const;
}

export function fightBoutByHand(run: FieldRun, table: TableOptions) {
  return openActivityBout(ladderRequest(run, table));
}

/** The mat can keep the current stop's bout while its player steps back to the Ladder map or reloads. */
export function ladderBoutPaused(run: FieldRun) {
  return run.status === "active" && activityIsSaved(boutSetup(run).event);
}

export const resumeLadderBout = (run: FieldRun) => { if (ladderBoutPaused(run)) navigate({ page: "playtest", resume: true }); };

/** Take over a bout mid-reel: the mat opens on the cut save and files the result into the run like a bout fought by hand. */
export function takeOverOnMat(run: FieldRun, saved: SavedSession, table: TableOptions, onOpen: () => void) {
  return openActivityBout({ ...ladderRequest(run, table), restore: saved }, { beforeOpen: () => {
    if (!fieldRunIsCurrent(run)) return false;
    onOpen();
  } });
}
