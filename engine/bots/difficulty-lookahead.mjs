// Master's look-ahead (engine/bots/difficulty.mjs): each option is tried on a copy of the table, played forward with
// Certified judgement and scored. A copy is dealt blind (the opponent's hidden hand dealt again) unless the policy peeks;
// a blind look-ahead weighs each option over several deals, so it plays the odds instead of one imagined hand
// (docs/decisions/auto-rewards/auto-lookahead.md).
import { focus } from "./bots.mjs";
import { cloneGame } from "../game-clone.mjs";
import { num, peekAtHand, rollFor, sum } from "./difficulty-reading.mjs";

// ---- Look-ahead (Master) -----------------------------------------------------------------

/** The policy that plays look-ahead copies forward; difficulty.mjs registers Certified judgement once, at load. */
let simulationJudge = null;
export function setSimulationJudge(policy) { simulationJudge = policy; }

const WIN_SCORE = 1e6;
/**
 * The deals a blind look-ahead averages each option over (a game plan's `redeals` habit overrides it). One deal
 * overfit a single imagined hand. Two lift Balanced Auto by about 2 points against Student, and four by about 4, but
 * four cost a phone up to 300 ms on a move, so two is the most that fits the phone budget
 * (docs/decisions/auto-rewards/auto-lookahead.md).
 */
export const BLIND_REDEALS = 2;

/** Play a copy forward with Certified judgement for every seat until `done` says stop. */
function playOut(sim, done, maxSteps = 80) {
  const judge = simulationJudge;
  for (let step = 0; step < maxSteps && sim.winner === null; step += 1) {
    if (sim.pendingChoice) {
      const choice = judge.chooseChoice(sim, sim.pendingChoice);
      if (!sim.resolveChoice(choice) && !sim.resolveChoice(sim.defaultChoice())) return;
      continue;
    }
    if (sim.phase === "Honor" || done(sim)) return;
    const legal = sim.getLegalActions();
    if (!legal.length || !sim.applyAction(judge.chooseAction(sim, legal))) return;
  }
}

export const sameSide = (game, player, other) => Boolean(other) && (other.id === player.id || other.team === player.team);

/**
 * How the look-ahead weighs a table (a style's `evaluation` habit multiplies each term). The defaults are the level's
 * own numbers: HP, 0.45 per XP and 0.25 per Focus, with Speed and Momentum not counted.
 */
export const DEFAULT_EVALUATION = /* @__PURE__ */ Object.freeze({ ownHp: 1, foeHp: 1, xp: 1, focus: 1, speed: 0, momentum: 0 });
const evaluationOf = (profile) => (profile.evaluation ? { ...DEFAULT_EVALUATION, ...profile.evaluation } : DEFAULT_EVALUATION);

function fighterValue(sim, player, weights, hpWeight) {
  if (player.eliminated) return -20;
  const speed = weights.speed ? weights.speed * (num(player.speed) + num(player.tempSpeed)) : 0;
  // Momentum is counted in Hits' worth (a Hit or a Block fills perHit), so a weight of 1 values a Hit like 1 HP.
  const momentum = weights.momentum && typeof sim.momentum === "function" ? weights.momentum * sim.momentum(player) / (sim.comboRules?.momentum?.perHit || 25) : 0;
  return player.hp * hpWeight + (player.hp <= 0 ? -20 : 0) + player.xp * 0.45 * weights.xp + player.focus * 0.25 * weights.focus + speed + momentum;
}

/** Table value from one seat's point of view: its fighter against the average opponent. */
function evaluate(sim, seat, weights = DEFAULT_EVALUATION) {
  const me = sim.players[seat];
  if (sim.winner !== null) return sameSide(sim, me, sim.players[sim.winner]) ? WIN_SCORE : -WIN_SCORE;
  const foes = sim.players.filter((player) => player.id !== me.id && !sameSide(sim, me, player));
  return fighterValue(sim, me, weights, weights.ownHp) - sum(foes.map((foe) => fighterValue(sim, foe, weights, weights.foeHp))) / Math.max(1, foes.length);
}

/** Shuffle `cards` in place, in an order seeded from the table (`salt`) that never advances the game's RNG. */
function blindShuffle(profile, game, cards, salt) {
  let state = Math.floor(rollFor(profile, game, salt) * 2 ** 32) >>> 0;
  for (let index = cards.length - 1; index > 0; index -= 1) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    const other = state % (index + 1);
    [cards[index], cards[other]] = [cards[other], cards[index]];
  }
  return cards;
}

/**
 * A copy of the table as a player who does not peek can know it: each opponent's hidden hand is dealt again from the
 * cards it could be (its hand and deck together), and the player's own deck is in an order it cannot know either, both
 * seeded from the table without advancing the game's RNG. Every option is weighed on the same deals (`deal` names
 * one), so the look-ahead plays the odds instead of reading a hand or the next draw.
 */
function blindCopy(profile, game, seat, deal = 0) {
  const sim = cloneGame(game);
  const me = sim.players[seat];
  if (!me) return sim;
  // The first deal keeps the salt it always had; each further deal is its own.
  const salt = (name) => (deal ? `${name}:${deal}` : name);
  blindShuffle(profile, game, me.deck ?? [], salt(`blind-deck:${seat}`));
  for (const foe of sim.players) {
    if (foe.id === seat || sameSide(sim, me, foe) || !foe.hand?.length || !foe.deck?.length) continue;
    const unseen = blindShuffle(profile, game, [...foe.hand, ...foe.deck], salt(`blind:${foe.id}`));
    foe.hand.splice(0, foe.hand.length, ...unseen.slice(0, foe.hand.length));
    foe.deck.splice(0, foe.deck.length, ...unseen.slice(foe.hand.length));
  }
  return sim;
}

/** An option's score for `seat`: the mean over the deals weighed (the real table when peeking); null when it can't be tried. */
function scoreOf(game, seat, candidate, apply, profile) {
  const turnOwner = game.activePlayer;
  // Only a policy that peeks (Master, decision 48) looks ahead with the opponent's real hand, so it needs one deal.
  const deals = peekAtHand ? 1 : profile.redeals ?? BLIND_REDEALS;
  let total = 0;
  for (let deal = 0; deal < deals; deal += 1) {
    try {
      const sim = peekAtHand ? cloneGame(game) : blindCopy(profile, game, seat, deal);
      if (!apply(sim, candidate)) return null;
      playOut(sim, (state) => state.activePlayer !== turnOwner || state.phase !== "Yell");
      total += evaluate(sim, seat, evaluationOf(profile));
    } catch {
      return null;
    }
  }
  return total / deals;
}

/** Try each option on its own copies, finish the current Yell, and keep the best scored for `seat`. */
export function bestBySimulation(game, seat, candidates, apply, profile) {
  let best = null;
  for (const candidate of candidates) {
    const value = scoreOf(game, seat, candidate, apply, profile);
    if (value !== null && (!best || value > best.value)) best = { candidate, value };
  }
  return best?.candidate ?? null;
}
