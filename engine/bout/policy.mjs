/**
 * One policy table (docs/auto-play.md §1): every judgement a seat can play with is a plain spec, and `policyFor(spec)`
 * builds it once.
 *
 *   { level }                          a difficulty ("student" | "certified" | "master", engine/bots/difficulty.mjs)
 *   { level, habits?, peeksAtHand? }   the level following a game plan (an Auto style, a coaching call)
 *   { ..., rollKey? }                  the same judgement with its rolls dealt anew (a measurement's noise check);
 *                                      without one a policy rolls exactly as it always has
 *
 * Auto styles are named specs (`styleSpec`). Policies are replay-safe (their randomness is seeded from the game state),
 * so one policy object can serve every session that asks for the same spec. Framework-free and deterministic.
 */
import { coachedPolicy, difficultyPolicy } from "../bots/difficulty.mjs";
import { withAnswerMemo } from "../bots/boss-memo.mjs";

/** How often each level answers a revision 3 Boss's memo (engine/bots/boss-memo.mjs); a spec's `answerMemo` habit overrides it. */
const ANSWER_MEMO = { student: 0.5, certified: 1, master: 1 };

const cache = new Map();

/** A spec's cache key: the same judgement always has the same key, whatever order its habits were written in. */
function specKey(spec) {
  const sorted = (value) => (value && typeof value === "object" && !Array.isArray(value)
    ? Object.fromEntries(Object.keys(value).sort().map((key) => [key, sorted(value[key])]))
    : value);
  return JSON.stringify(sorted({ level: spec.level, habits: spec.habits ?? null, peeksAtHand: spec.peeksAtHand ?? null, ...(spec.rollKey ? { rollKey: spec.rollKey } : {}) }));
}

/** Whether a stored spec is well formed (a save is data from storage, so it is checked before use). */
export const validSpec = (spec) => Boolean(spec) && typeof spec === "object" && typeof spec.level === "string" && spec.level.length > 0
  && (spec.habits === undefined || (Boolean(spec.habits) && typeof spec.habits === "object" && !Array.isArray(spec.habits)))
  && (spec.peeksAtHand === undefined || typeof spec.peeksAtHand === "boolean")
  && (spec.rollKey === undefined || typeof spec.rollKey === "string");

/**
 * The policy for a spec, built once. A bare level is `difficultyPolicy(level)`; habits or a peeking rule make it
 * `coachedPolicy(level, habits, { peeksAtHand })`. Either way it answers a revision 3 Boss's memo (the `answerMemo`
 * habit, 0..1, defaulting by level), which changes nothing outside such a fight. A string is read as `{ level }`.
 */
export function policyFor(spec) {
  const resolved = typeof spec === "string" ? { level: spec } : spec;
  if (!validSpec(resolved)) throw new Error(`Not a policy spec: ${JSON.stringify(spec)}`);
  const key = specKey(resolved);
  if (!cache.has(key)) {
    const { answerMemo, ...habits } = resolved.habits ?? {};
    const plain = !Object.keys(habits).length && resolved.peeksAtHand === undefined;
    const rolls = resolved.rollKey ? { rollKey: resolved.rollKey } : {};
    const policy = plain
      ? difficultyPolicy(resolved.level, rolls)
      : coachedPolicy(resolved.level, habits, { ...(resolved.peeksAtHand === undefined ? {} : { peeksAtHand: resolved.peeksAtHand }), ...rolls });
    cache.set(key, withAnswerMemo(policy, answerMemo ?? ANSWER_MEMO[resolved.level] ?? 1));
  }
  return cache.get(key);
}

/**
 * An Auto style as a named spec: the styles file's base judgement and peeking rule with the style's habits, plus
 * `extra` habits laid over them (the Corporate Ladder's `ladderHabits`). Throws on an unknown style.
 */
export function styleSpec(styles, styleId, extra = {}) {
  const style = styles.styles.find((entry) => entry.id === styleId);
  if (!style) throw new Error(`Unknown Auto style ${styleId}`);
  return { level: styles.base, habits: { ...style.habits, ...extra }, peeksAtHand: styles.peeksAtHand };
}

/** The seat a game is waiting on: whoever must answer a pending choice, else whoever is acting. */
const seatOf = (game, pending = game.pendingChoice) => (pending ? pending.playerId : game.activePlayer);

/**
 * One policy that plays each seat by its own: `bySeat(seat)` returns the policy for a seat. For raw `Game.run` loops
 * (simulators and probes) that take a single policy; a BoutSession seats its controllers itself.
 */
export function seatedPolicy(bySeat) {
  return Object.freeze({
    chooseAction: (game, legal) => bySeat(seatOf(game)).chooseAction(game, legal),
    chooseChoice: (game, pending) => bySeat(seatOf(game, pending)).chooseChoice(game, pending),
  });
}
