// The chapter board (framework §3): a directed graph of spaces, the one mover `move()` and the board-changing
// effects. Every movement (a kept die, the pocket, the wheel, an event that moves the peg) walks edge by edge through
// `continueMove`: passing effects apply, a crossroads asks for a branch, an open unseen story stop halts the peg (its
// scene plays, then the move resumes with the pips left) and an open boss gate ends the move. Nothing jumps the gate.
import { conditionMet } from "./conditions.mjs";
import { nextRng, intBetween } from "./streams.mjs";
import { enqueue, runFacts } from "./run-state.mjs";
import { spaceResolvers } from "./types.mjs";

/** Space kinds a board may use (§3.2). */
export const SPACE_KINDS = /* @__PURE__ */ Object.freeze(["start", "bout", "elite", "boss-gate", "event", "shop", "rest", "training", "story", "treasure", "hazard", "crossroads", "shortcut", "witness", "door", "key", "carbon"]);
/** Which spaces of a kind a lap mutation may turn into another (`board.transform`, §3.5). */
export const TRANSFORM_WHERE = /* @__PURE__ */ Object.freeze(["any", "visited", "won"]);
/**
 * Board shapes (§3.1, SM2-222): `hand` (positions authored by hand over the board art), a ring with themed wings, a
 * figure-8 of two lobes crossing at the middle, two loops joined by one-way bridges, a ladder of switchbacks, and a hub
 * with spokes that run in toward the middle and back out. The shape is how the board is drawn and how its wings sit; the
 * rules read only the spaces and their edges.
 */
export const TOPOLOGIES = /* @__PURE__ */ Object.freeze(["hand", "ring-wings", "figure-8", "two-loops", "switchback", "hub-spokes"]);
/** Kinds an event may never plant over or swap: the board's skeleton. */
export const FIXED_KINDS = /* @__PURE__ */ Object.freeze(["start", "boss-gate", "story", "door", "key", "crossroads", "shortcut"]);

const boardOf = (env, state) => env.pkg.chapters.get(state.chapterId).board;
export const tileOf = (env, state, id) => boardOf(env, state).tiles.get(id);
/** A space's kind now: an event or lap mutation may have changed it. */
export const kindOf = (env, state, id) => state.tiles[id]?.kind ?? tileOf(env, state, id).kind;

/** Whether a door is open: opened by an effect, or its `opensWhen` condition holds. */
export function doorOpen(env, state, id) {
  const tile = tileOf(env, state, id);
  if (state.tiles[id]?.open !== undefined) return state.tiles[id].open;
  return tile.opensWhen ? conditionMet(tile.opensWhen, runFacts(env, state)) : false;
}

/** The exits a peg may take from a space: a closed door is a wall. */
function openExits(env, state, id) {
  return (boardOf(env, state).exits.get(id) ?? []).filter((next) => kindOf(env, state, next) !== "door" || doorOpen(env, state, next));
}

/** Whether the boss gate is open: the chapter's `gateOpens` condition holds, or the last lap has started. */
export function gateOpen(env, state) {
  const laps = { ...env.pkg.rules.laps, ...env.pkg.chapters.get(state.chapterId).laps };
  return state.lapsDone + 1 >= laps.max || conditionMet(laps.gateOpens, runFacts(env, state));
}

/** The laps the gate waits for: the `lapsDone` its condition asks (read from the data), or every lap but the last. */
export function lapsForGate(laps) {
  const asked = (condition) => (condition ? Math.max(condition.lapsDone ?? 0, ...(condition.allOf ?? []).map(asked)) : 0);
  return asked(laps.gateOpens) || laps.max - 1;
}

/** The gate in words: open, or what it still waits for. */
export const gateText = (env, state) => {
  const chapter = env.pkg.chapters.get(state.chapterId);
  if (gateOpen(env, state)) return "Gate open: the boss is waiting.";
  const stopsLeft = (chapter.storyStops ?? []).filter((stop) => !state.seenScenes.includes(stop.scene)).length;
  const lapsLeft = Math.max(0, lapsForGate({ ...env.pkg.rules.laps, ...chapter.laps }) - state.lapsDone);
  const parts = [stopsLeft ? `${stopsLeft} story stop${stopsLeft === 1 ? "" : "s"}` : "", lapsLeft ? `${lapsLeft} lap${lapsLeft === 1 ? "" : "s"}` : ""].filter(Boolean);
  return `Gate closed: ${parts.join(" and ") || "almost there"} to go.`;
};

/** The story stop on a space, when it is one: its scene and the lap it opens on. */
export function storyStopAt(env, state, id) {
  const tile = tileOf(env, state, id);
  if (kindOf(env, state, id) !== "story" || !tile.scene) return null;
  const stop = env.pkg.chapters.get(state.chapterId).storyStops?.find((entry) => entry.scene === tile.scene);
  return { scene: tile.scene, opensOnLap: stop?.opensOnLap ?? 1 };
}

/** Whether a story stop's scene is open and not yet seen (the peg halts there). */
export function storyStopWaiting(env, state, id) {
  const stop = storyStopAt(env, state, id);
  return Boolean(stop && state.lapsDone + 1 >= stop.opensOnLap && !state.seenScenes.includes(stop.scene));
}

/** The spaces ahead of the peg along its default route (the first open exit at each junction). */
export function aheadOf(env, state, count, from = state.peg) {
  const tiles = [];
  let at = from;
  for (let step = 0; step < count; step += 1) {
    const next = openExits(env, state, at)[0];
    if (!next) break;
    tiles.push(next);
    at = next;
  }
  return tiles;
}

/** The forward route from the peg to the nearest space of a kind, or null (breadth first over open exits). */
function routeToNearest(env, state, kind) {
  const previous = new Map([[state.peg, null]]);
  const queue = [state.peg];
  while (queue.length) {
    const at = queue.shift();
    for (const next of openExits(env, state, at)) {
      if (previous.has(next)) continue;
      previous.set(next, at);
      if (kindOf(env, state, next) === kind) {
        const route = [next];
        for (let back = at; back !== state.peg; back = previous.get(back)) route.unshift(back);
        return route;
      }
      queue.push(next);
    }
  }
  return null;
}

/**
 * Starts a move of `steps`, or along the route to the nearest space of a kind (`to: { nearest }`). A move of steps that
 * starts while the peg is still walking (an event dealt as it passes a space) adds to the pips left, never drops them;
 * a route to a space replaces the walk, since it names where the peg ends.
 */
export function startMove(env, state, { steps, to }, log) {
  if (to?.nearest) {
    const route = routeToNearest(env, state, to.nearest);
    if (!route) { log.push({ kind: "noRoute", to: to.nearest }); return; }
    state.move = { remaining: route.length, planned: route };
  } else {
    state.move = { remaining: Math.max(0, steps) + pipsLeft(state), planned: [] };
  }
  log.push({ kind: "moveStart", steps: state.move.remaining, from: state.peg });
}

/** The pips a move in flight still has to walk (0 when the peg is standing). */
const pipsLeft = (state) => state.move?.remaining ?? 0;

/** Moves the peg straight to a space (a shortcut tube): no passing, then it lands. */
export function jumpTo(env, state, id, log) {
  state.peg = id;
  log.push({ kind: "jump", to: id });
  spaceResolvers.landOn(env, state, id, log, { exact: true });
}

/**
 * Walks the move in flight until it ends or pauses: a branch to choose, a story stop's scene, or a decision that a
 * passing effect queued. It is called again once the queue is empty, and carries on with the pips left.
 */
export function continueMove(env, state, log) {
  while (state.move && state.move.remaining > 0) {
    const exits = openExits(env, state, state.peg);
    if (!exits.length) { log.push({ kind: "stuck", at: state.peg }); state.move = null; return; }
    let next = state.move.planned.length ? state.move.planned.shift() : state.move.branch;
    if (!next || !exits.includes(next)) {
      if (exits.length > 1) { enqueue(state, { kind: "branch", at: state.peg, options: exits }); return; }
      next = exits[0];
    }
    state.move.branch = undefined;
    state.peg = next;
    state.move.remaining -= 1;
    state.passed[next] = (state.passed[next] ?? 0) + 1;
    log.push({ kind: "hop", to: next, left: state.move.remaining });
    if (kindOf(env, state, next) === "start") spaceResolvers.enterStart(env, state, log, { exact: state.move.remaining === 0 });
    if (kindOf(env, state, next) === "boss-gate" && gateOpen(env, state)) { state.move.remaining = 0; log.push({ kind: "forcedStop", at: next }); break; }
    if (state.move.remaining > 0 && storyStopWaiting(env, state, next)) {
      log.push({ kind: "halt", at: next, left: state.move.remaining });
      enqueue(state, { kind: "scene", scene: storyStopAt(env, state, next).scene, tile: next, halt: true });
      return;
    }
    if (state.move.remaining > 0) spaceResolvers.passOver(env, state, next, log);
    if (state.queue.length && state.move.remaining > 0) return;
  }
  if (!state.move) return;
  const forced = state.move.remaining === 0 && kindOf(env, state, state.peg) === "boss-gate";
  state.move = null;
  log.push({ kind: "moveEnd", at: state.peg });
  spaceResolvers.landOn(env, state, state.peg, log, { exact: !forced });
}

// ---------- Board-changing effects (§4.1) ----------

/** A space an event or a mutation may plant over or swap: not the skeleton, not a bout, not changed already this lap. */
const changeable = (env, state, id) => !FIXED_KINDS.includes(kindOf(env, state, id)) && !["bout", "elite", "carbon"].includes(kindOf(env, state, id)) && state.tiles[id]?.changedOnLap !== state.lapsDone + 1;

/** Plants a kind on a changeable space ahead (`ahead: [min, max]` spaces, drawn on the board stream). */
export function plantTile(env, state, { tileKind, ahead = [2, 6], label }, log) {
  const tiles = aheadOf(env, state, ahead[1]).slice(ahead[0] - 1).filter((id) => changeable(env, state, id));
  if (!tiles.length) { log.push({ kind: "plant", tileKind, at: null }); return; }
  const id = tiles[intBetween(nextRng(state, "board"), 0, tiles.length - 1)];
  state.tiles[id] = { ...state.tiles[id], kind: tileKind, label: label ?? null, planted: true, changedOnLap: state.lapsDone + 1 };
  log.push({ kind: "plant", tileKind, at: id, label });
}

/** Swaps the kinds of two changeable spaces within `within` spaces ahead. */
export function swapAhead(env, state, { within = 6 }, log) {
  const tiles = aheadOf(env, state, within).filter((id) => changeable(env, state, id));
  if (tiles.length < 2) return;
  const rng = nextRng(state, "board");
  const first = tiles.splice(intBetween(rng, 0, tiles.length - 1), 1)[0];
  const second = tiles[intBetween(rng, 0, tiles.length - 1)];
  const [kindA, kindB] = [kindOf(env, state, first), kindOf(env, state, second)];
  state.tiles[first] = { ...state.tiles[first], kind: kindB };
  state.tiles[second] = { ...state.tiles[second], kind: kindA };
  log.push({ kind: "swap", tiles: [first, second] });
}

/** Whether a space fits a transform's `where`: any, landed on, or a bout won there. */
const fits = (state, id, where) => where === "visited" ? (state.visited[id] ?? 0) > 0 : where === "won" ? state.bouts.some((bout) => bout.tile === id && bout.won) : true;

/**
 * Turns spaces of one kind into another (a lap mutation, §3.5): a visited event becomes a Carbon challenge, a won fight
 * becomes training. `count` spaces drawn on the board stream (1 by default), or every one with `all`. Never the
 * board's skeleton, never the peg's own space.
 */
export function transformTiles(env, state, { from, tileKind, where = "any", count = 1, all = false, label }, log) {
  if (FIXED_KINDS.includes(from) || FIXED_KINDS.includes(tileKind)) return;
  const candidates = [...boardOf(env, state).tiles.keys()].filter((id) => id !== state.peg && kindOf(env, state, id) === from && fits(state, id, where));
  const rng = nextRng(state, "board");
  const chosen = all ? candidates : Array.from({ length: Math.min(count, candidates.length) }, () => candidates.splice(intBetween(rng, 0, candidates.length - 1), 1)[0]);
  for (const id of chosen) {
    state.tiles[id] = { ...state.tiles[id], kind: tileKind, label: label ?? null, changedOnLap: state.lapsDone + 1 };
    log.push({ kind: "transform", at: id, from, to: tileKind });
  }
}

/** Every shop on the board restocks (and reopens): a fresh stock is drawn on the next visit. */
export function restockShops(env, state, effect, log) {
  const shops = [...boardOf(env, state).tiles.keys()].filter((id) => kindOf(env, state, id) === "shop");
  for (const id of shops) state.tiles[id] = { ...state.tiles[id], stock: null, bought: [], closedLap: undefined, changedOnLap: state.lapsDone + 1 };
  if (shops.length) log.push({ kind: "restock", at: shops });
}

/** Opens or closes the board's doors (the nearest one, or all with `all`). */
export function setDoor(env, state, { state: doorState = "open", all = false }, log) {
  const doors = [...boardOf(env, state).tiles.values()].filter((tile) => tile.kind === "door").map((tile) => tile.id);
  const open = doorState === "open";
  // The first door that would change (the nearest one in board order), or every door with `all`.
  const changing = doors.filter((id) => doorOpen(env, state, id) !== open);
  for (const id of all ? changing : changing.slice(0, 1)) { state.tiles[id] = { ...state.tiles[id], open, changedOnLap: state.lapsDone + 1 }; log.push({ kind: "door", at: id, open }); }
}

/** Sets a state on the nearest space of a kind ahead: `closed` until the next lap, or `restock` (a fresh stock). */
export function setTileState(env, state, { nearest, state: tileState }, log) {
  const route = routeToNearest(env, state, nearest);
  if (!route) return;
  const id = route.at(-1);
  const current = state.tiles[id] ?? {};
  state.tiles[id] = tileState === "restock" ? { ...current, stock: null, closedLap: undefined } : { ...current, closedLap: state.lapsDone };
  log.push({ kind: "tileState", at: id, state: tileState });
}

/** Shows what the next spaces hold (the app draws it; the run notes it). */
export function revealAhead(env, state, { ahead = 6 }, log) {
  log.push({ kind: "reveal", tiles: aheadOf(env, state, ahead).map((id) => ({ id, kind: kindOf(env, state, id) })) });
}
