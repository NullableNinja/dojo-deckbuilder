/**
 * "Knockout on the table" (docs/briefs/x-factor-case-study.md, proposal 7 "Finish it"): can a seat win before its fighting
 * turn ends, by some line of its own plays, with every other seat answering as it would? Generic: it asks the engine what
 * is legal and plays it out on private copies of the table (game-clone.mjs), the way the Kata Problems solver walks a
 * puzzle's lines (app/learn/kata-problems.ts), so it never names a card and never touches the real game or its dice.
 *
 * The turn searched is the seat's Initiate (equip, tag, activate, pass on) and its Yell (Attacks and other Yell plays);
 * passing the Yell, the Ascend and the next seat's turn end the line. A budget of lines tried keeps it bounded: past it,
 * the answer is "not found", never a guess.
 */
import { cloneGame } from "../game-clone.mjs";

/** The phases a seat can still knock out in on its own turn; anything else has passed the chance. */
const FIGHTING_PHASES = new Set(["Initiate", "Yell"]);
/** Plays that cannot change who wins this turn (the Market, promotions, practice draws for later) are not tried. */
const TRIED_ACTIONS = new Set(["pass", "play-attack", "play-card", "activate-equipment", "equip", "tag", "hide", "resolve-choice"]);

/** Copies that count events as the real game does, so a rival's seeded reads answer as they will on the table. */
const FAITHFUL = { keepEventCount: true };

/** The default answer for a seat that is not searching: the engine's own default choice. */
const defaultAnswer = (game) => game.defaultChoice();

/**
 * Lets the other seats answer what they must (a block, a reaction), each by `answer`, until the searching seat must act
 * again, the turn moves on or the game ends. Returns false if an answer is refused (the line is abandoned).
 */
function settleOthers(game, seat, answer) {
  for (let guard = 0; guard < 60; guard += 1) {
    game.advanceAutomaticEvents();
    if (game.winner !== null) return true;
    const pending = game.pendingChoice;
    if (!pending || pending.playerId === seat) return true;
    if (!game.resolveChoice(answer(game, game.getPendingChoice()))) return false;
  }
  return false;
}

/** The searching seat's options here: its own pending choice, or its turn's plays (never passing out of the Yell). */
function optionsFor(game, seat) {
  const pending = game.pendingChoice;
  if (pending?.playerId === seat) return pending.options.map((option) => ({ choice: { optionId: option.id } }));
  if (game.activePlayer !== seat || !FIGHTING_PHASES.has(game.phase)) return [];
  return game.getLegalActions(seat)
    .filter((action) => TRIED_ACTIONS.has(action.type) && !(action.type === "pass" && game.phase === "Yell"))
    .map((action) => ({ action }));
}

const stillThisTurn = (game, seat, turn) => game.winner === null && game.turns === turn && (game.pendingChoice ? true : game.activePlayer === seat && FIGHTING_PHASES.has(game.phase));

/**
 * Whether `seat` can win before its fighting turn ends. `game` is read only (every line is tried on a copy). `answer`
 * gives another seat's choice the way that seat would make it (its controller's policy). `limit`: how many lines to
 * try at most. Returns the line found (the decisions, in order) or null.
 */
export function knockoutLine(game, seat, { answer = defaultAnswer, limit = 250 } = {}) {
  if (game.winner !== null) return null;
  const owns = game.pendingChoice ? game.pendingChoice.playerId === seat : game.activePlayer === seat && FIGHTING_PHASES.has(game.phase);
  if (!owns) return null;
  const turn = game.turns;
  let budget = limit;
  const walk = (sim, line) => {
    if (sim.winner === seat) return line;
    if (!stillThisTurn(sim, seat, turn) || budget <= 0) return null;
    for (const option of optionsFor(sim, seat)) {
      if (budget <= 0) return null;
      budget -= 1;
      const next = cloneGame(sim, FAITHFUL);
      next.advanceAutomaticEvents();
      const applied = option.choice ? next.resolveChoice(option.choice) : next.applyAction(option.action);
      if (!applied || !settleOthers(next, seat, answer)) continue;
      const found = walk(next, [...line, option]);
      if (found) return found;
    }
    return null;
  };
  const start = cloneGame(game, FAITHFUL);
  if (!settleOthers(start, seat, answer)) return null;
  return walk(start, []);
}

/** Whether a knockout is on the table for `seat` this turn (knockoutLine found one). */
export const knockoutAvailable = (game, seat, options) => knockoutLine(game, seat, options) !== null;
