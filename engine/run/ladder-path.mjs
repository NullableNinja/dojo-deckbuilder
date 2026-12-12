// The Corporate Ladder's walk (plan 3): one flat list of stops, floors and half floors in climbing order. A half floor
// sits after its floor's boss and counts as the floor above it (`floor`), so handFloor, records, references and
// commendations keep their meaning. Each half floor deals one fork layout; both lanes sit in the list and the walk
// skips the lane not taken. Layouts are dealt per half floor from a seeded generator, never two of the same trade in
// a row and never one trade more than `maxPerTrade` times a run.
import { stepRng } from "./seeds.mjs";

/** The step `dealLayouts` keys half floor `half`'s generator on (app: stepRng(seed, LAYOUT_STEP + half)). */
export const LAYOUT_STEP = 9000;
/** The most forks in one run that may offer the same trade. */
export const MAX_PER_TRADE = 2;

const halfStop = (base, stop, slot, part, lane) => {
  const { kind, deck, ...rest } = stop;
  return { kind, ...rest, ...base, part, ...(lane ? { lane } : {}), ...(deck ? { deck } : {}), slot };
};

/** The stops of one half floor: its head, the fork, both lanes, then its tail. */
function halfFloorStops(config, halfFloor, half, layout) {
  const base = { floor: halfFloor.after + 1, segment: "half", half };
  const shape = config.halfFloorShape;
  const stops = [];
  const push = (stop, part, lane) => stops.push(halfStop(base, stop, stops.length, part, lane));
  for (const stop of shape.head ?? []) push(stop, "head");
  push({ kind: "fork", ...(layout ? { layout: layout.id, trade: layout.trade } : {}) }, "fork");
  for (const lane of layout?.lanes ?? []) for (const stop of lane.stops) push(stop, "lane", lane.id);
  for (const stop of shape.tail ?? []) push(stop, "tail");
  return stops;
}

/**
 * Every stop of a run in order: floor stops `{ kind, floor, index, segment: "floor" }` and half-floor stops
 * `{ kind, floor, segment: "half", half, part: "head" | "fork" | "lane" | "tail", lane?, deck?, slot, ... }` (plus the
 * shape's own fields, e.g. `payoffs` on a stop that deals a due errand payoff, `twist` on a rival). `layouts[half]` is the layout dealt for each half
 * floor (dealLayouts); without one, a half floor shows only its head, fork and tail.
 */
export function buildStops(config, layouts = []) {
  const stops = [];
  config.floors.forEach((floor, floorIndex) => {
    floor.stops.forEach((kind, index) => stops.push({ kind, floor: floorIndex, index, segment: "floor" }));
    (config.halfFloors ?? []).forEach((halfFloor, half) => {
      if (halfFloor.after === floorIndex) stops.push(...halfFloorStops(config, halfFloor, half, layouts[half]));
    });
  });
  return stops;
}

/** The index after `index` on the walk, skipping the lane not taken (`lanes[half]` is "a" or "b"); stops.length at the end. */
export function nextStopIndex(stops, index, lanes = {}) {
  for (let next = index + 1; next < stops.length; next += 1) {
    const stop = stops[next];
    const taken = stop.lane === undefined ? undefined : lanes[stop.half];
    if (stop.lane === undefined || taken === undefined || taken === stop.lane) return next;
  }
  return stops.length;
}

/** The layouts that may follow `dealt` (no trade twice in a row, none more than `maxPerTrade` times). */
function allowedAfter(layouts, dealt, maxPerTrade) {
  const last = dealt.at(-1)?.trade;
  const times = (trade) => dealt.filter((layout) => layout.trade === trade).length;
  return layouts.filter((layout) => layout.trade !== last && times(layout.trade) < maxPerTrade);
}

/**
 * One fork layout per half floor, deterministically. `seedOrRngFor` is the run's seed (each half floor then draws from
 * stepRng(seed, LAYOUT_STEP + half)) or a function `half => rng` (the app passes its own stepRng).
 */
export function dealLayouts(config, seedOrRngFor, { maxPerTrade = MAX_PER_TRADE } = {}) {
  const rngFor = typeof seedOrRngFor === "function" ? seedOrRngFor : (half) => stepRng(seedOrRngFor, LAYOUT_STEP + half);
  const layouts = config.halfFloorShape?.layouts ?? [];
  const dealt = [];
  for (let half = 0; half < (config.halfFloors ?? []).length; half += 1) {
    const allowed = allowedAfter(layouts, dealt, maxPerTrade);
    const choices = allowed.length ? allowed : layouts;
    dealt.push(choices[Math.floor(rngFor(half).next() * choices.length)]);
  }
  return dealt;
}

/**
 * Trade variety over many runs (for ladder:check and tests): how many consecutive fork pairs share a trade, the most
 * times one trade appears in a single run, and how often each trade and layout is dealt. `seeds` is a list or a count.
 */
export function forkTradeStats(config, seeds) {
  const list = Array.isArray(seeds) ? seeds : Array.from({ length: seeds }, (_, index) => index + 1);
  const stats = { runs: list.length, pairs: 0, sameTradePairs: 0, maxPerTradeInRun: 0, trades: {}, layouts: {} };
  for (const seed of list) {
    const dealt = dealLayouts(config, seed);
    const perRun = {};
    dealt.forEach((layout, index) => {
      stats.trades[layout.trade] = (stats.trades[layout.trade] ?? 0) + 1;
      stats.layouts[layout.id] = (stats.layouts[layout.id] ?? 0) + 1;
      perRun[layout.trade] = (perRun[layout.trade] ?? 0) + 1;
      if (index > 0) { stats.pairs += 1; if (dealt[index - 1].trade === layout.trade) stats.sameTradePairs += 1; }
    });
    stats.maxPerTradeInRun = Math.max(stats.maxPerTradeInRun, ...Object.values(perRun));
  }
  return stats;
}
