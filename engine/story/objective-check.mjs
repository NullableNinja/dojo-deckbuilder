// The validator's rules for a chapter's board objective (rebuild-2026-12 §5.3): a known kind, and a board that can meet
// it. Counting kinds need enough marked spaces (or exact landings that give progress); carrying kinds name a pickup and
// a dropoff on the board; the hazard kinds mark at least one space; the gate kinds carry their line and never hold the
// gate shut on themselves (their goal is filed at the gate). Called by package-check.mjs; reports through its
// collector. Pure.
import { OBJECTIVE_KINDS } from "./objectives.mjs";
import { COUNTING_KINDS } from "./effects.mjs";
import { lapsForGate } from "./board.mjs";

const CARRYING = /* @__PURE__ */ Object.freeze(["deliver", "escort"]);
const MARKS_HAZARDS = /* @__PURE__ */ Object.freeze(["avoid", "escort"]);
const AT_THE_GATE = /* @__PURE__ */ Object.freeze(["underRolls", "hold"]);

/** The ways a board's objective can move: objective spaces, and exact landings that give objective progress. */
const objectiveSources = (board) => (board.tiles ?? []).filter((tile) => tile.objective || (tile.exact?.effects ?? []).some((effect) => effect.kind === "objective.progress")).length;
const marks = (board) => (board.tiles ?? []).filter((tile) => tile.objective);
const asksObjectiveDone = (condition) => JSON.stringify(condition ?? {}).includes('"objectiveDone"');
const positiveInteger = (value) => Number.isInteger(value) && value >= 1;

/** The most steps one roll can move: the larger of two kept d6. */
const MOST_STEPS_A_ROLL = 6;

/** The next spaces from each space: the board's edges and its shortcut exits. */
function exitsOf(board) {
  const exits = new Map((board.tiles ?? []).map((tile) => [tile.id, tile.exit ? [tile.exit] : []]));
  for (const [from, to] of board.edges ?? []) exits.get(from)?.push(to);
  return exits;
}

/** The fewest steps from one space to another, never entering a space `blocked` says no to (Infinity if none). */
function fewestSteps(exits, from, to, blocked = () => false) {
  const seen = new Map([[from, 0]]);
  const queue = [from];
  while (queue.length) {
    const at = queue.shift();
    for (const next of exits.get(at) ?? []) {
      if (next === to) return seen.get(at) + 1;
      if (seen.has(next) || blocked(next)) continue;
      seen.set(next, seen.get(at) + 1);
      queue.push(next);
    }
  }
  return Infinity;
}

/** Checks a chapter's objective against its board (tiles as a Map by id) and the package's rules. */
export function checkObjective(report, file, chapter, board, tiles, rules) {
  const objective = chapter.objective;
  if (!objective) return;
  const kind = objective.kind ?? "collect";
  if (!OBJECTIVE_KINDS.includes(kind)) { report.error(file, "objective.kind", `"${kind}" is not an objective kind. Objective kinds: ${OBJECTIVE_KINDS.join(", ")}.`); return; }
  if (COUNTING_KINDS.includes(kind) && objectiveSources(board) < objective.count) report.error(file, "tiles", `the objective needs ${objective.count} ways to progress; the board marks ${objectiveSources(board)} (objective spaces, or exact landings that give objective.progress).`);
  if (CARRYING.includes(kind)) checkCarry(report, file, objective, tiles);
  if (MARKS_HAZARDS.includes(kind) && !marks(board).length) report.error(file, "tiles", `a ${kind} objective needs at least one space marked "objective" (the spaces to keep clear of).`);
  if (kind === "avoid" && objective.allowed !== undefined && !(Number.isInteger(objective.allowed) && objective.allowed >= 0)) report.error(file, "objective.allowed", "allowed is how many marked spaces a clean lap may land on: a whole number, 0 or more.");
  if (kind === "underRolls" && !positiveInteger(objective.count)) report.error(file, "objective.count", "an underRolls objective needs count: the most rolls that reach the gate in time.");
  if (kind === "hold" && !positiveInteger(objective.line)) report.error(file, "objective.line", "a hold objective needs line: the HP the run must not fall below before the gate.");
  if (AT_THE_GATE.includes(kind) && asksObjectiveDone(chapter.laps?.gateOpens)) report.error(file, "laps.gateOpens", `a ${kind} objective is filed at the gate, so the gate cannot wait for it (objectiveDone).`);
  checkReachable(report, file, chapter, board, tiles, rules, kind);
}

/** The events a chapter can be dealt: its own pool, the act and global pools its mix draws on, every event set, and their chains. */
function dealtEvents(entry, arc, context) {
  const mix = { ...context.rules.mix, ...entry.chapter.events?.mix };
  const act = entry.chapter.events?.act ?? arc?.act;
  const pools = [`chapter:${entry.chapter.id}`, ...(mix.act > 0 ? [`act:${act}`] : []), ...(mix.global > 0 ? ["global"] : []), ...[...context.pools.keys()].filter((pool) => pool.startsWith("set:"))];
  const dealt = pools.flatMap((pool) => (context.pools.get(pool) ?? []).map(({ event }) => event));
  const everyEvent = new Map([...context.pools.values()].flat().map(({ event }) => [event.id, event]));
  for (let index = 0; index < dealt.length; index += 1) for (const next of dealt[index].next ?? []) if (everyEvent.has(next.event) && !dealt.includes(everyEvent.get(next.event))) dealt.push(everyEvent.get(next.event));
  return dealt;
}

/** A goal that does not count steps cannot be moved by `objective.progress` from its board, its script or any event it can be dealt. */
export function checkProgressSources(report, file, entry, arc, context) {
  const kind = entry.chapter.objective?.kind ?? "collect";
  if (COUNTING_KINDS.includes(kind)) return;
  for (const [where, value] of [["board", entry.board], ["script", entry.script], ...dealtEvents(entry, arc, context).map((event) => [`event ${event.id}`, event])]) {
    if (JSON.stringify(value ?? null).includes('"objective.progress"')) report.error(file, "objective.kind", `a ${kind} objective does not count steps, so nothing it can meet may give objective.progress (${where} does).`);
  }
}

/** Whether the goal can be met at all on this board, with the run's numbers. */
function checkReachable(report, file, chapter, board, tiles, rules, kind) {
  const objective = chapter.objective;
  const exits = exitsOf(board);
  const marked = (id) => Boolean(tiles.get(id)?.objective);
  if (kind === "hold" && objective.line > rules.startingHp) report.error(file, "objective.line", `the line (${objective.line} HP) is above the starting HP (${rules.startingHp}), so the goal is missed before the first roll.`);
  if (kind === "avoid" && (objective.allowed ?? 0) >= marks(board).length) report.error(file, "objective.allowed", `allowed (${objective.allowed}) lets a lap land on every marked space (${marks(board).length}), so the goal cannot be missed.`);
  if (kind === "escort" && fewestSteps(exits, objective.pickup, objective.dropoff, marked) === Infinity) report.error(file, "objective.dropoff", "no road from the pickup to the dropoff stays clear of the marked spaces.");
  if (kind === "underRolls") {
    const fewest = lapsForGate({ ...rules.laps, ...chapter.laps }) * Math.ceil(fewestSteps(exits, board.start, board.start) / MOST_STEPS_A_ROLL);
    // A warning, not an error: nudges, pocket dice and pips bonuses can beat six steps a roll.
    if (objective.count < fewest) report.warn(file, "objective.count", `the gate takes about ${fewest} rolls on this board (its laps at ${MOST_STEPS_A_ROLL} steps a roll); ${objective.count} may be out of reach.`);
  }
  // A story stop that halts a move is neither landed on nor passed, so it cannot be one of these goals' spaces.
  if (CARRYING.includes(kind) || MARKS_HAZARDS.includes(kind)) {
    const ends = [objective.pickup, objective.dropoff].filter(Boolean);
    for (const tile of board.tiles ?? []) if (tile.kind === "story" && (tile.objective || ends.includes(tile.id))) report.error(file, `tiles.${tile.id}`, `a story stop cannot be a ${kind} objective's space: a move that halts there neither lands nor passes.`);
  }
}

function checkCarry(report, file, objective, tiles) {
  for (const end of ["pickup", "dropoff"]) if (!tiles.has(objective[end])) report.error(file, `objective.${end}`, `the ${end} must be a space on the board; "${objective[end]}" is not.`);
  if (objective.pickup && objective.pickup === objective.dropoff) report.error(file, "objective.dropoff", "the dropoff must be a different space from the pickup.");
  for (const end of ["pickup", "dropoff"]) if (tiles.get(objective[end])?.objective) report.error(file, `objective.${end}`, `the ${end} cannot also be a marked space.`);
}
