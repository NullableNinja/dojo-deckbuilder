// A replay code for checks that need the film room's viewer (#replay/<code>): one seeded Quick Duel played out by
// the engine's own defaults, as tests/result/replay-code.test.mjs does, so the same build always gives the same code.
import { EngineSession } from "../../app/mat/engine-session.ts";
import { encodeReplay } from "../../app/replay/replay-code.ts";

/** Enough steps to finish any seeded duel; a duel that is still going after this many is a bug, not slowness. */
const STEP_LIMIT = 4000;

export async function seededReplayCode(seed = 77) {
  EngineSession.cardPoolSource = () => null;
  const session = new EngineSession({ mode: "quick-duel", seed, fighters: ["DDB-CHR-CORE-001", "DDB-CHR-CORE-005"], humanSeats: [0], rulesVersion: "check", table: { cardPool: null }, difficulty: "certified" });
  for (let step = 0; step < STEP_LIMIT && !session.over; step += 1) {
    session.game.advanceAutomaticEvents();
    if (!session.humanToAct()) session.stepBots(200);
    else if (session.game.pendingChoice) session.choose(session.game.defaultChoice().optionId);
    else session.act(session.game.defaultAction(session.legalFor(0)));
  }
  if (!session.over) throw new Error(`replay fixture: seed ${seed} did not finish in ${STEP_LIMIT} steps`);
  return encodeReplay(session.save());
}
