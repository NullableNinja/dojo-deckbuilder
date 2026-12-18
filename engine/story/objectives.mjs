// Board objectives (rebuild-2026-12 §5.3, S2): each chapter's `objective.kind` is a resolver over the few moments of a
// run that can move a goal on: the peg lands on a space or passes one, a lap ends, a bout is lost, the peg reaches the
// open gate, and every action settles. The kinds are data words; none names a chapter, case or fighter. Which spaces
// count is content: a space marked `objective` is a goal for the counting kinds and a hazard for `avoid` and `escort`,
// and `deliver` / `escort` name their `pickup` and `dropoff` spaces. A goal is a bonus: failing one never ends a run.
import { advanceObjective, finishObjective } from "./effects.mjs";

const objectiveOf = (env, state) => env.pkg.chapters.get(state.chapterId).objective;
const marked = (env, state, id) => Boolean(env.pkg.chapters.get(state.chapterId).board.tiles.get(id)?.objective);
const settled = (state) => state.objective.done || state.objective.failed;

/** A goal met by a moment rather than a count: announced, then filed (the counting kinds log their own progress). */
function complete(env, state, log) {
  log.push({ kind: "objectiveDone" });
  finishObjective(env, state, log);
}

function fail(state, reason, log) {
  state.objective.failed = true;
  log.push({ kind: "objectiveFailed", reason });
}

// ---------- Counting: land on N marked spaces (collect, key, exact) ----------

const counting = {
  // A marked space is filed as taken even after the goal is met, so it stops showing as a goal.
  marksWhenSettled: true,
  landed(env, state, id, log) {
    if (!marked(env, state, id) || state.tiles[id]?.objectiveTaken) return;
    state.tiles[id] = { ...state.tiles[id], objectiveTaken: true };
    advanceObjective(env, state, 1, log);
  },
  role: (env, state, id) => (marked(env, state, id) && !state.tiles[id]?.objectiveTaken ? "goal" : null),
  status: (env, state, objective) => `${state.objective.progress}/${objective.count}`,
};

// ---------- Carrying: pick a thing up at one space and bring it to another (deliver, escort) ----------

function reachDropoff(env, state, id, log) {
  const objective = objectiveOf(env, state);
  if (!state.objective.carrying && id === objective.pickup) { state.objective.carrying = true; log.push({ kind: "objectivePickup", at: id }); return; }
  if (state.objective.carrying && id === objective.dropoff) { state.objective.carrying = false; complete(env, state, log); }
}

function drop(state, reason, log) {
  if (!state.objective.carrying) return;
  state.objective.carrying = false;
  log.push({ kind: "objectiveDropped", reason });
}

const carrying = (losesOnHazard) => ({
  landed(env, state, id, log) {
    if (losesOnHazard && marked(env, state, id)) drop(state, "hazard", log);
    reachDropoff(env, state, id, log);
  },
  passed(env, state, id, log) {
    if (losesOnHazard && marked(env, state, id)) drop(state, "hazard", log);
    if (state.objective.carrying && id === objectiveOf(env, state).dropoff) reachDropoff(env, state, id, log);
  },
  boutLost: losesOnHazard ? undefined : (env, state, log) => drop(state, "bout", log),
  role(env, state, id) {
    const objective = objectiveOf(env, state);
    if (losesOnHazard && marked(env, state, id)) return "avoid";
    if (state.objective.done) return null;
    if (id === objective.pickup && !state.objective.carrying) return "pickup";
    return id === objective.dropoff ? "dropoff" : null;
  },
  status: (env, state) => (state.objective.done ? "done" : state.objective.carrying ? "carrying" : "not picked up yet"),
});

// ---------- Avoiding: finish a whole lap landing on no more marked spaces than allowed ----------

const avoiding = {
  landed(env, state, id, log) {
    if (!marked(env, state, id)) return;
    state.objective.hits = (state.objective.hits ?? 0) + 1;
    log.push({ kind: "objectiveHit", at: id, hits: state.objective.hits });
  },
  lapEnded(env, state, log) {
    if ((state.objective.hits ?? 0) <= (objectiveOf(env, state).allowed ?? 0)) { complete(env, state, log); return; }
    state.objective.hits = 0;
  },
  role: (env, state, id) => (marked(env, state, id) ? "avoid" : null),
  status: (env, state, objective) => ((state.objective.hits ?? 0) <= (objective.allowed ?? 0) ? "clean so far this lap" : "not this lap: try the next"),
};

// ---------- Holding a line to the gate: in N rolls or fewer (underRolls), HP at or above a line (hold) ----------

const toTheGate = (stillHolding, reason, status) => ({
  watch(env, state, log) { if (!stillHolding(state, objectiveOf(env, state))) fail(state, reason, log); },
  // The roll that reaches the gate counts too, so the line is checked again before the goal is filed.
  atGate(env, state, log) { if (stillHolding(state, objectiveOf(env, state))) complete(env, state, log); else fail(state, reason, log); },
  role: () => null,
  status,
});

const RESOLVERS = /* @__PURE__ */ Object.freeze({
  collect: counting,
  key: counting,
  exact: counting,
  deliver: carrying(false),
  escort: carrying(true),
  avoid: avoiding,
  underRolls: toTheGate((state, objective) => state.rolls <= objective.count, "rolls", (env, state, objective) => `${state.rolls}/${objective.count} rolls`),
  hold: toTheGate((state, objective) => state.hp >= objective.line, "hp", (env, state, objective) => `HP ${state.hp}, line ${objective.line}`),
});

/** The objective kinds a chapter may name. */
export const OBJECTIVE_KINDS = /* @__PURE__ */ Object.freeze(Object.keys(RESOLVERS));

function resolverOf(env, state) {
  const objective = objectiveOf(env, state);
  return objective ? RESOLVERS[objective.kind] ?? counting : null;
}

/** The resolver for the run's objective, or null when the chapter has none or it is already done or failed. */
const live = (env, state) => (settled(state) ? null : resolverOf(env, state));

export function objectiveLanded(env, state, id, log) {
  const resolver = resolverOf(env, state);
  if (resolver && (resolver.marksWhenSettled || !settled(state))) resolver.landed?.(env, state, id, log);
}
export const objectivePassed = (env, state, id, log) => live(env, state)?.passed?.(env, state, id, log);
export const objectiveLapEnded = (env, state, log) => live(env, state)?.lapEnded?.(env, state, log);
export const objectiveBoutLost = (env, state, log) => live(env, state)?.boutLost?.(env, state, log);
export const objectiveAtGate = (env, state, log) => live(env, state)?.atGate?.(env, state, log);
export const objectiveWatch = (env, state, log) => live(env, state)?.watch?.(env, state, log);

/** What a space is to the objective now: a "goal", a space to "avoid", the "pickup" or the "dropoff"; null otherwise. */
export const objectiveRole = (env, state, id) => resolverOf(env, state)?.role(env, state, id) ?? null;

/** The objective's progress in a few words for the strip ("2/3", "carrying", "4/9 rolls", "done", "missed"). */
export function objectiveStatus(env, state) {
  const objective = objectiveOf(env, state);
  if (!objective) return null;
  if (state.objective.done) return "done";
  if (state.objective.failed) return "missed";
  return resolverOf(env, state).status(env, state, objective);
}
