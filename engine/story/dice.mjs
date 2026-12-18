// Dice (framework §3.3): a tray of dice defined in data (faces, or wheel segments), pick two to throw, keep one,
// pocket the other for a later turn, nudge the kept die by one, or reroll both. Faces are read generically; the
// engine never branches on a die's id. Every throw draws on the `dice` stream only. Build dice carry their trade-off
// as data: `companion` (always thrown with the pair you pick, so three dice land, but `noPocket`: nothing is pocketed
// that turn), `choose: [min, max]` (the player picks the face) and `becomes` (after one throw the tray holds that die
// instead: a loaded die is spent).
import { intBetween, nextRng, pickWeighted } from "./streams.mjs";

/** A die from the package, or a plain d6 when the id is the built-in `d6`. */
export function dieOf(env, id) {
  // The starting tray is two plain d6 (DEFAULT_RULES.startingTray, §3.3), so a package need not define one.
  return env.pkg.dice.get(id) ?? (id === "d6" ? { id: "d6", name: "Plain die", faces: [1, 2, 3, 4, 5, 6] } : null);
}

/** One die's throw: a face, or a wheel segment resolved to steps, a route (`to`) or a choice of steps. */
function throwDie(env, rng, dieId) {
  const die = dieOf(env, dieId);
  if (!die) throw new Error(`Unknown die ${dieId}`);
  // A `choose` die (the Loaded die, §3.3) lands on the player's pick, so it draws nothing from the stream.
  if (die.choose) return { die: dieId, label: die.name, choose: [...die.choose] };
  if (die.type !== "wheel") return { die: dieId, steps: die.faces[intBetween(rng, 0, die.faces.length - 1)] };
  const segment = pickWeighted(rng, die.segments, (entry) => entry.weight ?? 1);
  const { move } = segment;
  if (move.range) return { die: dieId, label: segment.label, steps: intBetween(rng, move.range[0], move.range[1]) };
  if (move.to) return { die: dieId, label: segment.label, to: move.to };
  return { die: dieId, label: segment.label, choose: move.choose };
}

/** Tray positions whose die is always thrown alongside the picked pair (`companion` dice). */
export const companionsOf = (env, state) => state.tray.map((id, index) => (dieOf(env, id)?.companion ? index : -1)).filter((index) => index >= 0);

/** The pairs of tray positions a player may throw (one pair when the tray holds two dice); companions are never picked. */
export function throwablePairs(env, state) {
  const pairs = [];
  const seen = new Set();
  const picks = state.tray.map((_, index) => index).filter((index) => !companionsOf(env, state).includes(index));
  for (let at = 0; at < picks.length; at += 1) {
    const first = picks[at];
    for (const second of picks.slice(at + 1)) {
      // Two pairs of the same dice are one choice (§3.3, no empty taps), so each pair of die ids is listed once.
      const key = [state.tray[first], state.tray[second]].sort().join("+");
      if (!seen.has(key)) { seen.add(key); pairs.push([first, second]); }
    }
  }
  return pairs;
}

/**
 * Throws the picked pair and any companion dice on the dice stream. A die that `becomes` another is spent by its throw:
 * the tray holds the new die from now on (a reroll throws the new one).
 */
export function throwDice(env, state, pair, log) {
  const rng = nextRng(state, "dice");
  const thrown = [...pair, ...companionsOf(env, state)];
  const results = thrown.map((index) => throwDie(env, rng, state.tray[index]));
  state.thrown = { pair, results };
  log.push({ kind: "throw", results });
  for (const index of thrown) {
    const becomes = dieOf(env, state.tray[index])?.becomes;
    if (becomes) { log.push({ kind: "dice", action: "spent", die: state.tray[index], becomes }); state.tray[index] = becomes; }
  }
  return results;
}

// Three dice land when a companion is thrown, and the Third die's trade-off is no pocket that turn (§3.3).
/** Whether the thrown dice allow a pocket: two dice, none of them `noPocket`. */
const pocketable = (env, state) => state.thrown.results.length === 2 && !state.thrown.results.some((result) => dieOf(env, result.die)?.noPocket);

const numeric = (result) => Number.isFinite(result.steps);

// The equivalence test is the engine's, never the app's (§3.3; Appendix D, 45): a trivial throw moves without a tap.
/** Whether every result is the same choice (no empty taps): equal steps, and nothing to pocket, nudge or reroll. */
export function trivialThrow(env, state) {
  const [first, ...rest] = state.thrown.results;
  const pocketRoom = pocketable(env, state) && state.pocket.length < state.tokens.pocket;
  return numeric(first) && rest.every((result) => numeric(result) && result.steps === first.steps) && !pocketRoom && !state.tokens.nudge && !state.tokens.reroll;
}

/** Every keep the player may make on a throw: which die, whether to pocket the other, a nudge, steps for a choose result. */
export function keepActions(env, state) {
  const actions = [];
  const pocketRoom = pocketable(env, state) && state.pocket.length < state.tokens.pocket;
  state.thrown.results.forEach((result, index) => {
    const other = state.thrown.results[1 - index];
    // The pocket keeps a face to play instead of a later throw (§3.3); a wheel route or a choose result has no face.
    const pockets = pocketRoom && numeric(other) ? [false, true] : [false];
    const nudges = numeric(result) && state.tokens.nudge > 0 ? [0, -1, 1] : [0];
    const steps = result.choose ? Array.from({ length: result.choose[1] - result.choose[0] + 1 }, (_, at) => result.choose[0] + at) : [undefined];
    for (const pocket of pockets) for (const nudge of nudges) for (const chosen of steps) {
      if (numeric(result) && result.steps + nudge < 1) continue;
      actions.push({ type: "keep", index, pocket, nudge, ...(chosen ? { steps: chosen } : {}) });
    }
  });
  return actions;
}

/** The move a kept die makes: steps (nudged, minus any pip debt, at least 1) or a route to the nearest space of a kind. */
export function keptMove(state, action) {
  const result = state.thrown.results[action.index];
  if (result.to) return { to: result.to };
  const base = result.choose ? action.steps : result.steps;
  return { steps: Math.max(1, base + (action.nudge ?? 0) + state.modifiers.nextMovePips) };
}
