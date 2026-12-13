// The app's headless runner: engine/bout/play-out.mjs `playOut` through the app's setup normaliser (EngineSession: card
// pool, printing, Care Package, table revision). A bout played to its end with nobody watching, every seat by its
// controller (or `computer`, the policy for computer seats without a spec). The one bout worker (app/mat/bout.worker.ts)
// plays the sparring reports, Forge sparring and the Story odds through this; Node tests call those runners directly.
import { EngineSession, type BotPolicy, type SessionSetup } from "./engine-session.ts";

/** Play `setup` to its end (or `limit` batches of bot moves) and return the finished session. */
export function playOut(setup: SessionSetup, { computer, limit }: { computer?: BotPolicy; limit?: number } = {}): EngineSession {
  const session = new EngineSession(setup, computer);
  session.runToEnd(limit);
  return session;
}
