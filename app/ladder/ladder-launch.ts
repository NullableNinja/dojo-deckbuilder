// Fight a Ladder bout yourself: the run's bout, set up as the engine plays it, launched on the mat.
import { boutSetup, type FieldRun } from "./ladder-run";
import { OFFERS_AUTO, queueLaunch, savedDuelEvent, type LaunchRequest } from "../play/launch-queue";
import type { SavedSession } from "../mat/engine-session";
import { navigate } from "../shell/routing";

export function fightBoutByHand(run: FieldRun, table: Parameters<typeof queueLaunch>[0]["table"]) {
  const setup = boutSetup(run);
  queueLaunch({ mode: "quick-duel", fighterId: setup.fighterId, opponentId: setup.opponentId, seed: setup.seed, table, difficulty: setup.difficulty, event: setup.event, position: setup.position, auto: OFFERS_AUTO });
  navigate({ page: "playtest" });
}

/** The mat can keep the current stop's bout while its player steps back to the Ladder map or reloads. */
export function ladderBoutPaused(run: FieldRun) {
  const saved = savedDuelEvent();
  if (!saved || run.status !== "active") return false;
  const event = boutSetup(run).event;
  return saved.kind === event.kind && saved.id === event.id;
}

export const resumeLadderBout = () => navigate({ page: "playtest" });

/** Take over a bout mid-reel: the mat opens on the cut save and files the result into the run like a bout fought by hand. */
export function takeOverOnMat(run: FieldRun, saved: SavedSession, table: Parameters<typeof queueLaunch>[0]["table"]) {
  const setup = boutSetup(run);
  queueLaunch({ mode: "quick-duel", fighterId: setup.fighterId, opponentId: setup.opponentId, seed: setup.seed, table, difficulty: setup.difficulty, event: setup.event as LaunchRequest["event"], position: setup.position, auto: OFFERS_AUTO, restore: saved });
  navigate({ page: "playtest" });
}
