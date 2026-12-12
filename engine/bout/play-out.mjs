/**
 * The one headless runner (docs/auto-play.md §5): a bout played to its end with nobody watching, every seat by its
 * controller. The workers, the measuring scripts and the Ideas Lab play through it; `Game.run` stays the raw
 * high-throughput loop for the simulators (a test pins that both make the same decisions for the same judgement).
 */
import { BoutSession } from "./session.mjs";

/**
 * Play `setup` out under `controllers` (one per seat; engine/seat-control.mjs). `createGame(setup)` builds the game;
 * `computer` plays computer seats without a spec. Returns the finished session (its decisions, marks and save).
 */
export function playOut({ setup, controllers, createGame, computer, styles = { base: "certified", peeksAtHand: false, styles: [] }, limit = 3000 }) {
  const session = new BoutSession({ ...setup, ...(controllers ? { controllers } : {}) }, { createGame, computer, styles });
  session.runToEnd(limit);
  return session;
}

/** A playOut session's decisions in `Game.run`'s shape reduced to what both share: `{ kind, action }` or `{ kind, optionId }`. */
export const sessionDecisions = (session) => session.decisions.map((decision) => (decision.kind === "choice" ? { kind: "choice", optionId: decision.optionId } : { kind: "action", action: decision.action }));

/** `Game.run`'s decision log in the same reduced shape. */
export const runDecisions = (game) => game.decisions.map((decision) => (decision.kind === "choice" ? { kind: "choice", optionId: decision.choice.optionId } : { kind: "action", action: decision.action }));
