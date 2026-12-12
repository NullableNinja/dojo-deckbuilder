// Fight a Ladder bout yourself: the run's bout, set up as the engine plays it, launched on the mat.
import { boutSetup, type FieldRun } from "./ladder-run";
import { OFFERS_AUTO, queueLaunch } from "../play/launch-queue";
import { navigate } from "../shell/routing";

export function fightBoutByHand(run: FieldRun, table: Parameters<typeof queueLaunch>[0]["table"]) {
  const setup = boutSetup(run);
  queueLaunch({ mode: "quick-duel", fighterId: setup.fighterId, opponentId: setup.opponentId, seed: setup.seed, table, difficulty: setup.difficulty, event: setup.event, position: setup.position, auto: OFFERS_AUTO });
  navigate({ page: "playtest" });
}
