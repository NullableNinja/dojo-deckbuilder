// "Finish it" (docs/briefs/x-factor-case-study.md, proposal 7): while the computer plays a Ladder bout for the reel,
// note the first turn of yours where a knockout was on the table (the engine's generic query, engine/bout/knockout.mjs),
// so the reel can pause there and offer you the finishing turn. Only asked once the rival is low, so a bout costs a few
// searches, not one a turn. Framework-free and read-only: the bout plays exactly the same with or without it.
import { knockoutLine } from "../../engine/bout/knockout.mjs";

/** The rival's HP share at or under which your turn is worth asking about. A knockout from higher is rare and slow to find. */
const WITHIN_REACH = 0.4;

/** Where the reel can pause: the event your turn's Yell opened on (the take-over cut), its round, and the match's id. */
export type FinishChance = { eventIndex: number; round: number; matchId: string };

type ChanceGame = {
  winner: number | null; activePlayer: number; phase: string; turns: number; round: number; pendingChoice: unknown;
  events: unknown[]; players: { hp: number; maxHp: number; eliminated?: boolean }[];
};
type ChanceSession = {
  game: ChanceGame; listeners: ((mark: unknown, index: number) => void)[];
  controllerOf: (seat: number) => unknown; policyOf: (controller: unknown) => { chooseChoice: (game: unknown, pending: unknown) => { optionId: string } };
};

/** Whether the rivals of `seat` are low enough to ask: the lowest standing rival at or under WITHIN_REACH of its max HP. */
function rivalWithinReach(game: ChanceGame, seat: number) {
  return game.players.some((player, index) => index !== seat && !player.eliminated && player.hp > 0 && player.hp <= player.maxHp * WITHIN_REACH);
}

/**
 * Starts watching a session the computer is about to play; returns a reader for the first finish chance found (or
 * null). Attach it before the bout is played, like the tape recorder. The rivals answer the search as their own
 * controllers would. `limit`: the lines each search may try (knockout.mjs's default when not given).
 */
export function watchForFinishChance(session: ChanceSession, matchId: string, { seat = 0, limit }: { seat?: number; limit?: number } = {}): () => FinishChance | null {
  const game = session.game;
  let found: FinishChance | null = null;
  let askedTurn = -1;
  const answer = (sim: unknown, pending: { playerId: number }) => session.policyOf(session.controllerOf(pending.playerId)).chooseChoice(sim, pending);
  session.listeners.push(() => {
    if (found || game.winner !== null || game.pendingChoice || game.activePlayer !== seat || game.phase !== "Yell" || game.turns === askedTurn) return;
    askedTurn = game.turns;
    if (!rivalWithinReach(game, seat)) return;
    if (knockoutLine(game, seat, { answer: answer as never, limit })) found = { eventIndex: game.events.length - 1, round: game.round, matchId };
  });
  return () => found;
}
