// Escalate to HR: the raised-stakes table rule (docs/cleanup/pages-combo-ideas.md idea 6, plan.md §2.7 row 5).
//
// At a two-seat table with `stakes: { doubling: true }`, the player whose turn it is may `escalate` at the start of their
// turn (the Initiate phase): the stake on the table doubles if the other side signs the memo. The other side answers a
// pending choice of kind "escalation" with `accept-escalation` (play on at the doubled stake; the memo becomes theirs, so
// only they may escalate next) or `settle` (concede now: the escalating side wins at the old stake). The stake never goes
// past `limit` (default 4). Every escalation and answer is an ordinary engine decision, so saves and replays record it.
//
// A computer answers with seeded rollouts of the real engine from the current state (`escalationOdds`): it signs when it
// wins often enough that signing loses less than settling (the take point, 1 in 4). The rollouts sample what the
// computer cannot see (the other side's hand and both draw piles) from the game's own seed, so the same table always
// gets the same answer. Pay is not decided here: the result receipt carries the stake and the earn rule
// (content/packs.json earnRules.ideas "escalate") prices it.

import { cloneGame } from "../game-clone.mjs";
import { Rng } from "../rng.mjs";

/** The Play house rule (app/play/house-rules.ts) that switches this rule on: engine/table-options.mjs turns it into `stakes`. */
export const STAKES_HOUSE_RULE = "escalate";
export const ESCALATION = "escalation";
export const ACCEPT = "accept-escalation";
export const SETTLE = "settle";
/** Signing at a doubled stake beats settling once the answering side wins at least this often (2(2p - 1) >= -1). */
export const TAKE_POINT = 0.25;
/** How many rollouts a computer plays before it answers; enough to read the match, few enough to answer in a beat. */
export const ROLLOUTS = 8;
const DEFAULT_LIMIT = 4;
const ROLLOUT_STEPS = 4000;

/** The table's stake option, or null when stakes are off. `{ doubling: true, limit? }` (limit a power of two, 2..8). */
export function normaliseStakesOption(requested) {
  if (requested === undefined || requested === null) return null;
  if (typeof requested !== "object" || Array.isArray(requested)) throw new Error("Table option stakes must be null or { doubling: true, limit? }");
  if (!requested.doubling) return null;
  const limit = requested.limit ?? DEFAULT_LIMIT;
  if (![2, 4, 8].includes(limit)) throw new Error("Table option stakes.limit must be 2, 4 or 8");
  return limit === DEFAULT_LIMIT ? { doubling: true } : { doubling: true, limit };
}

/** Escalation needs exactly two sides of one fighter each and no Boss: a stake is between two people (or you and a bot). */
const twoSides = (game) => game.players.length === 2 && !game.players.some((player) => player.isBoss);

/** The table's stake state, made the first time it is read: `{ stake, holder (who signed last), raisedAtTurn }`. */
export function stakesOf(game) {
  game.stakes ??= { stake: 1, holder: null, raisedAtTurn: null };
  return game.stakes;
}

const limitOf = (game) => game.tableOptions.stakes?.limit ?? DEFAULT_LIMIT;

/** Whether `playerId` may escalate now. */
export function canEscalate(game, playerId) {
  if (game.winner !== null || game.pendingChoice || game.phase !== "Initiate" || playerId !== game.activePlayer) return false;
  const stakes = stakesOf(game);
  return (stakes.holder === null || stakes.holder === playerId) && stakes.raisedAtTurn !== game.turns && stakes.stake * 2 <= limitOf(game);
}

function escalate(game, playerId) {
  if (!canEscalate(game, playerId)) return false;
  const stakes = stakesOf(game);
  const answerer = game.players.find((player) => player.id !== playerId);
  const doubled = stakes.stake * 2;
  stakes.raisedAtTurn = game.turns;
  game.pendingChoice = {
    kind: ESCALATION, playerId: answerer.id, escalatedBy: playerId, stake: stakes.stake, doubled,
    prompt: `${game.players[playerId].character?.name ?? "Your opponent"} escalated to HR. Sign the memo and play on at ×${doubled}, or settle now and concede the bout at ×${stakes.stake}.`,
    options: [{ id: ACCEPT, label: `Sign it: play on at ×${doubled}` }, { id: SETTLE, label: `Settle: concede at ×${stakes.stake}` }],
  };
  game.emit({ type: "escalate", player: playerId, stake: stakes.stake, doubled });
  return true;
}

function answer(game, pending, selected) {
  const stakes = stakesOf(game);
  if (selected === ACCEPT) {
    stakes.stake = pending.doubled;
    stakes.holder = pending.playerId;
    game.emit({ type: "escalation-accepted", player: pending.playerId, stake: stakes.stake });
    return true;
  }
  game.emit({ type: "escalation-settled", player: pending.playerId, stake: stakes.stake });
  return game.declareWinner(game.players[pending.escalatedBy], "settled");
}

// ---- The computer's answer: seeded rollouts of the real engine ----------------------------------------------------

/** A 32-bit seed for rollout `index` of the decision the table is at (game seed, turn, round, stake). */
function rolloutSeed(game, index) {
  let hash = 2166136261 ^ (Number(game.seed) >>> 0);
  for (const part of [game.turns, game.round, stakesOf(game).stake, index]) hash = Math.imul(hash ^ (part >>> 0), 16777619) >>> 0;
  return hash || 1;
}

/** In a rollout copy, what `seat` cannot see is re-dealt: the other side's hand comes from its hand + deck, both decks shuffled. */
function sampleHidden(copy, seat, rng) {
  for (const player of copy.players) {
    if (player.id === seat) { rng.shuffle(player.deck); continue; }
    const pool = rng.shuffle([...player.hand, ...player.deck]);
    player.hand = pool.slice(0, player.hand.length);
    player.deck = pool.slice(player.hand.length);
  }
}

/**
 * How often the side answering `game.pendingChoice` (an escalation) wins if it signs: `rollouts` copies of the table, each
 * signed, re-dealt from what that side cannot see and played to the end by the computer. The real table never changes.
 */
export function escalationOdds(game, { rollouts = ROLLOUTS } = {}) {
  const pending = game.pendingChoice;
  if (pending?.kind !== ESCALATION) throw new Error("escalationOdds needs a pending escalation");
  const seat = pending.playerId;
  const team = game.players[seat].team;
  let wins = 0;
  const faults = [];
  for (let index = 0; index < rollouts; index += 1) {
    const rng = new Rng(rolloutSeed(game, index));
    const copy = cloneGame(game);
    copy.rng = rng;
    copy.lastPresentedChoice = null;
    copy.resolveChoice({ optionId: ACCEPT });
    sampleHidden(copy, seat, rng);
    // A rollout the engine cannot finish (an invariant fault in a sampled deal) is left out of the odds, never counted.
    try { copy.run({ maxSteps: ROLLOUT_STEPS }); } catch (error) { faults.push(String(error?.message ?? error)); continue; }
    const winner = copy.players[copy.winner ?? -1];
    if (winner && winner.team === team) wins += 1;
  }
  const finished = rollouts - faults.length;
  return finished > 0 ? wins / finished : TAKE_POINT;
}

/** The computer's answer: sign when the rollouts say it wins at least the take point, else settle. */
export const rolloutAnswer = (odds) => (odds >= TAKE_POINT ? ACCEPT : SETTLE);

// Odds measured elsewhere (the app's bout worker plays the same seeded rollouts off the main thread) for a live table,
// keyed by the decision the table is at. A primed value equals what escalationOdds would return here, so priming only
// saves the wait; it never changes an answer, a save or a replay.
const primed = new WeakMap();
const decisionKey = (game) => `${game.turns}:${game.round}:${stakesOf(game).stake}`;

/** Hand a live table the odds its next escalation answer will read (measured from the same state, e.g. in a worker). */
export function primeEscalationOdds(game, odds) { primed.set(game, { key: decisionKey(game), odds }); }

/** The odds for the escalation pending now: primed ones when they match this decision, else measured here. */
export function answerOdds(game) {
  const known = primed.get(game);
  return known && known.key === decisionKey(game) ? known.odds : escalationOdds(game);
}

/** @type {import("./hooks.mjs").TableRule} */
export const stakesRule = {
  id: "stakes",
  enabled: (game) => Boolean(game.tableOptions?.stakes?.doubling) && twoSides(game),
  extraActions: (game, playerId) => (canEscalate(game, playerId) ? [{ type: "escalate", playerId }] : []),
  applyAction: (game, action) => (action?.type === "escalate" ? escalate(game, action.playerId ?? game.activePlayer) : undefined),
  choiceKinds: {
    [ESCALATION]: {
      resolve: answer,
      defaultOption: (game) => rolloutAnswer(answerOdds(game)),
    },
  },
};
