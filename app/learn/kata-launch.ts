// Starting a Kata Problem from anywhere: queue it for #play, which hands it to the puzzle mat.
import type { KataProblem } from "./kata-problems.ts";
import { NEEDS_THE_PLAYER, queueLaunch } from "../play/launch-queue.ts";
import { navigate } from "../shell/routing";

export function launchKata(problem: Pick<KataProblem, "id" | "fighters" | "seed">, from?: string) {
  queueLaunch({ mode: "quick-duel", fighterId: problem.fighters[0], opponentId: problem.fighters[1], seed: problem.seed, table: {}, difficulty: "certified", event: { kind: "kata", id: problem.id, from }, auto: NEEDS_THE_PLAYER });
  navigate({ page: "playtest" });
}
