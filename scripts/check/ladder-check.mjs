#!/usr/bin/env node
// npm run ladder:check: the Corporate Ladder's plan-3 data cannot ship broken (docs/ladder-v2/contract.md).
// Reads content/field-test.json and content/ladder-events.json, checks the schema and the rules below, walks 500 seeded
// runs through the real engine/run dealers, prints a short report and exits 1 on any failure.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describeEffects, twistErrors, validateEffects } from "../../engine/run/effects.mjs";
import { dealEvent, duePayoff, flagsSetBy } from "../../engine/run/events.mjs";
import { buildStops, dealLayouts, forkTradeStats, nextStopIndex, MAX_PER_TRADE } from "../../engine/run/ladder-path.mjs";
import { bandOf } from "../../engine/run/twists.mjs";
import { stepRng } from "../../engine/run/seeds.mjs";
import { mergeById } from "../../engine/content/drop-ins.mjs";
import { readDropIns } from "../drop-ins/read.mjs";
import { STORY_ONLY, reservedWordProblems } from "../lib/reserved-words.mjs";

export const DECKS = Object.freeze(["office", "landing", "door", "wager", "errand", "payoff", "coffee-break", "notice"]);
export const LANE_STOP_KINDS = Object.freeze(["rival", "event", "boon", "shop", "infirmary"]);
export const LANE_DECKS = Object.freeze(["wager", "errand", "landing", "office", "coffee-break"]);
export const STAMPS = Object.freeze(["fight", "quiet", "risk"]);
export const PAYOFF_AT = Object.freeze(["door", "next-landing"]);
const REQUIRES_KEYS = ["flag", "worldFlag"];
const WALKS = 500;

const readJson = (url) => JSON.parse(readFileSync(url, "utf8"));

/** Every option of an event, second beats included, with its path. */
function* optionsOf(event) {
  const walk = function* (options, path) {
    for (const [index, option] of (options ?? []).entries()) {
      yield { option, path: `${path}[${index}]` };
      if (option.then) yield* walk(option.then.options, `${path}[${index}].then.options`);
    }
  };
  yield* walk(event.options, `${event.id}.options`);
}

function effectProblems(effects, path) {
  const errors = validateEffects(effects, path);
  if (errors.length) return errors;
  try { describeEffects(effects); return []; } catch (error) { return [`${path}: cannot be described (${error.message})`]; }
}

function checkEvents(events) {
  const errors = [];
  const ids = new Set();
  for (const event of events) {
    if (ids.has(event.id)) errors.push(`${event.id}: duplicate id`);
    ids.add(event.id);
    if (!DECKS.includes(event.deck)) errors.push(`${event.id}: unknown deck "${event.deck}"`);
    if (!event.title || !event.options?.length) errors.push(`${event.id}: needs a title and options`);
    for (const key of Object.keys(event.requires ?? {})) if (!REQUIRES_KEYS.includes(key)) errors.push(`${event.id}: requires.${key} is not ${REQUIRES_KEYS.join(" or ")}`);
    for (const { option, path } of optionsOf(event)) {
      if (!option.label) errors.push(`${path}: needs a label`);
      if (option.then && option.effects) errors.push(`${path}: a second beat carries its effects in its own options`);
      if (option.then && !option.then.options?.length) errors.push(`${path}.then: needs options`);
      errors.push(...effectProblems(option.effects, `${path}.effects`));
    }
  }
  return errors;
}

function checkErrands(config, events) {
  const errors = [];
  const halfIds = config.halfFloors.map((half) => half.id);
  const laneDecks = new Set(config.halfFloorShape.layouts.flatMap((layout) => layout.lanes.flatMap((lane) => lane.stops.map((stop) => stop.deck))));
  const payoffStops = [...config.halfFloorShape.head, ...config.halfFloorShape.tail].map((stop) => stop.payoffs).filter(Boolean);
  for (const errand of events.filter((event) => event.deck === "errand")) {
    const flags = flagsSetBy(errand);
    if (!flags.length) errors.push(`${errand.id}: an errand must set a flag`);
    if (!PAYOFF_AT.includes(errand.payoff)) errors.push(`${errand.id}: payoff must be ${PAYOFF_AT.join(" or ")}`);
    if (!payoffStops.includes(errand.payoff)) errors.push(`${errand.id}: no half-floor stop pays off at "${errand.payoff}"`);
    if (!laneDecks.has("errand")) errors.push(`${errand.id}: no fork route deals errands`);
    for (const flag of flags) if (!events.some((event) => event.deck === "payoff" && event.requires?.flag === flag)) errors.push(`${errand.id}: no payoff requires "${flag}"`);
    // An errand paid on the next landing needs a next landing wherever it can be dealt.
    const where = errand.places?.length ? errand.places : halfIds;
    if (errand.payoff === "next-landing" && where.includes(halfIds.at(-1))) errors.push(`${errand.id}: can be dealt on the last half floor, where no next landing comes`);
  }
  // Every requires.flag can be set earlier: some event sets it.
  const settable = new Set(events.flatMap(flagsSetBy));
  for (const event of events) if (event.requires?.flag && !settable.has(event.requires.flag)) errors.push(`${event.id}: requires flag "${event.requires.flag}" that no event sets`);
  return errors;
}

function checkLayouts(config) {
  const errors = [];
  const { layouts } = config.halfFloorShape;
  const trades = new Set(layouts.map((layout) => layout.trade));
  if (layouts.length < 8) errors.push(`fork: ${layouts.length} layouts, at least 8 wanted`);
  if (trades.size < 5) errors.push(`fork: ${trades.size} trades, at least 5 wanted`);
  for (const layout of layouts) {
    if (!layout.trade) errors.push(`${layout.id}: needs a trade`);
    if (layout.lanes?.length !== 2) errors.push(`${layout.id}: needs exactly two lanes`);
    for (const lane of layout.lanes ?? []) {
      const where = `${layout.id}.${lane.id}`;
      if (lane.stops?.length !== 2) errors.push(`${where}: a route is always two stops`);
      if (!STAMPS.includes(lane.stamp)) errors.push(`${where}: stamp must be ${STAMPS.join(", ")}`);
      if (!lane.name || !lane.prize || !lane.tags?.length) errors.push(`${where}: needs a name, tags and a prize`);
      for (const stop of lane.stops ?? []) {
        if (!LANE_STOP_KINDS.includes(stop.kind)) errors.push(`${where}: stop kind "${stop.kind}" is not allowed on a route`);
        if (stop.kind === "event" && !LANE_DECKS.includes(stop.deck)) errors.push(`${where}: deck "${stop.deck}" is not allowed on a route`);
      }
    }
  }
  const stats = forkTradeStats(config, WALKS);
  if (stats.sameTradePairs) errors.push(`fork: ${stats.sameTradePairs} consecutive forks share a trade over ${WALKS} runs`);
  if (stats.maxPerTradeInRun > MAX_PER_TRADE) errors.push(`fork: a trade appears ${stats.maxPerTradeInRun} times in one run`);
  return { errors, stats };
}

/** The most stops of each deck one walk can meet: floors, half-floor heads and tails, and the worst routes (≤2 per trade). */
export function deckDemand(config) {
  const demand = {};
  const add = (deck, count) => { demand[deck] = (demand[deck] ?? 0) + count; };
  for (const floor of config.floors) add("office", floor.stops.filter((kind) => kind === "event").length);
  const halves = config.halfFloors.length;
  for (const stop of [...config.halfFloorShape.head, ...config.halfFloorShape.tail]) if (stop.deck) add(stop.deck, halves);
  const decks = new Set(config.halfFloorShape.layouts.flatMap((layout) => layout.lanes.flatMap((lane) => lane.stops.map((stop) => stop.deck).filter(Boolean))));
  for (const deck of decks) {
    const perTrade = {};
    for (const layout of config.halfFloorShape.layouts) {
      const most = Math.max(...layout.lanes.map((lane) => lane.stops.filter((stop) => stop.deck === deck).length));
      perTrade[layout.trade] = Math.max(perTrade[layout.trade] ?? 0, most);
    }
    const worst = Object.values(perTrade).flatMap((count) => Array(MAX_PER_TRADE).fill(count)).sort((a, b) => b - a).slice(0, halves);
    add(deck, worst.reduce((sum, count) => sum + count, 0));
  }
  return demand;
}

function checkDeckSizes(config, events) {
  const demand = deckDemand(config);
  const supply = (deck) => events.filter((event) => event.deck === deck && !event.requires).length;
  return Object.entries(demand).filter(([deck, need]) => supply(deck) < need).map(([deck, need]) => `deck ${deck}: ${supply(deck)} cards for up to ${need} stops on one walk`);
}

function checkSeatOnly(config, events) {
  const errors = [];
  for (const [band, twists] of Object.entries(config.eliteTwists).filter(([key]) => key !== "summary")) {
    for (const twist of twists) errors.push(...twistErrors(twist, `eliteTwists.${band}.${twist.id}`), ...effectProblems(twist.prize, `eliteTwists.${band}.${twist.id}.prize`));
  }
  for (const entry of config.bossCases) errors.push(...twistErrors(entry, `bossCases.${entry.id}`), ...effectProblems(entry.prize, `bossCases.${entry.id}.prize`));
  for (const variant of config.rival.variants) errors.push(...twistErrors(variant, `rival.${variant.id}`), ...effectProblems(variant.win, `rival.${variant.id}.win`));
  for (const notice of events.filter((event) => event.deck === "notice")) errors.push(...twistErrors(notice.twist, `notice.${notice.id}.twist`));
  for (const shop of config.shops) for (const [index, item] of shop.stock.entries()) errors.push(...effectProblems(item.effects, `shops.${shop.id}.stock[${index}]`));
  for (const choice of config.infirmary.choices) errors.push(...effectProblems(choice.effects, `infirmary.${choice.id}`));
  return errors;
}

/** One sentence: ends with a full stop and has no other sentence break inside. */
export const oneSentence = (line) => /\.$/.test(line) && !/[.!?]\s/.test(line.slice(0, -1));

function checkNotices(events) {
  const notices = events.filter((event) => event.deck === "notice");
  const errors = notices.length === 5 ? [] : [`notice: ${notices.length} Building Notices, 5 wanted`];
  for (const notice of notices) {
    if (!notice.line || notice.line.length >= 80) errors.push(`notice.${notice.id}: line must be under 80 characters`);
    else if (!oneSentence(notice.line)) errors.push(`notice.${notice.id}: line must be one sentence`);
  }
  return errors;
}

const placeOf = (config, stop) => (stop.segment === "half" ? config.halfFloors[stop.half].id : config.floors[stop.floor].id);

/**
 * Walks `walks` seeded runs as a new player (nothing finished, nothing seen): dealt layouts, a random route per fork,
 * every event stop dealt (a due payoff first), random options. Returns problems and how often each payoff was met.
 */
export function walkRuns(config, events, walks = WALKS) {
  const errors = [];
  const paid = {};
  const deckRules = config.incidentDeck;
  for (let seed = 1; seed <= walks; seed += 1) {
    const stops = buildStops(config, dealLayouts(config, seed));
    const lanes = {};
    let flags = [];
    const seen = [];
    const rng = stepRng(seed, 7000);
    for (let index = 0; index < stops.length; index = nextStopIndex(stops, index, lanes)) {
      const stop = stops[index];
      if (stop.kind === "fork") lanes[stop.half] = rng.next() < 0.5 ? "a" : "b";
      if (stop.kind !== "event") continue;
      const deck = stop.deck ?? "office";
      const payoff = stop.payoffs ? duePayoff({ events, flags, seen, at: stop.payoffs }) : null;
      const event = payoff ?? dealEvent({ events, deck, band: bandOf(config, stop.floor), place: placeOf(config, stop), flags, seen, fresh: [], runsFinished: 0, rarityWeights: deckRules.rarityWeights, unseenWeight: deckRules.unseenWeight, pacing: deckRules.pacedDecks.includes(deck) ? deckRules.pacing : null }, rng);
      if (!event) { errors.push(`seed ${seed}: stop ${index} (${deck} at ${placeOf(config, stop)}) dealt nothing`); continue; }
      if (seen.includes(event.id)) errors.push(`seed ${seed}: ${event.id} repeated inside the run`);
      seen.push(event.id);
      if (payoff) paid[payoff.id] = (paid[payoff.id] ?? 0) + 1;
      let options = event.options;
      while (options?.length) {
        const option = options[Math.floor(rng.next() * options.length)];
        for (const effect of option.effects ?? []) {
          if (effect.kind === "flag.set") flags = [...new Set([...flags, effect.flag])];
          if (effect.kind === "flag.clear") flags = flags.filter((flag) => flag !== effect.flag);
        }
        options = option.then?.options;
      }
    }
  }
  for (const payoff of events.filter((event) => event.deck === "payoff")) if (!paid[payoff.id]) errors.push(`${payoff.id}: never paid off in ${walks} walks`);
  return { errors: [...new Set(errors)].slice(0, 20), paid };
}

/** Reserved words: Story Mode's vocabulary stays out of the Ladder's data (scripts/lib/reserved-words.mjs). */
export function checkReservedWords(config, events) {
  const found = [
    reservedWordProblems("content/field-test.json", config, STORY_ONLY, "Story Mode"),
    ...events.map((event) => reservedWordProblems(`ladder event ${event.id}`, event, STORY_ONLY, "Story Mode")),
  ];
  return { errors: found.flatMap((each) => each.errors), warnings: found.flatMap((each) => each.warnings) };
}

/** Every check, as a report: `{ ok, sections: [{ name, errors }], stats }`. */
export function ladderCheck(config, events) {
  const layouts = checkLayouts(config);
  const reserved = checkReservedWords(config, events);
  const walk = walkRuns(config, events);
  const sections = [
    { name: "events and effects", errors: checkEvents(events) },
    { name: "errands and flags", errors: checkErrands(config, events) },
    { name: "fork layouts and trade variety", errors: layouts.errors },
    { name: "deck sizes", errors: checkDeckSizes(config, events) },
    { name: "seat-only twists, Cases, Notices; prizes", errors: checkSeatOnly(config, events) },
    { name: "Building Notice lines", errors: checkNotices(events) },
    { name: "reserved words (no Story Mode words)", errors: reserved.errors, warnings: reserved.warnings },
    { name: `${WALKS} seeded walks (no repeats, nothing empty, every payoff reachable)`, errors: walk.errors },
  ];
  return { ok: sections.every((section) => !section.errors.length), sections, stats: { fork: layouts.stats, demand: deckDemand(config), paid: walk.paid } };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const config = readJson(new URL("../../content/field-test.json", import.meta.url));
  const { events: deck } = readJson(new URL("../../content/ladder-events.json", import.meta.url));
  // The deck file plus every event dropped in content/additions/ladder-events/ (content:check explains a bad one).
  const events = mergeById(deck, readDropIns("ladder-events"));
  const report = ladderCheck(config, events);
  const counts = Object.entries(events.reduce((tally, event) => ({ ...tally, [event.deck]: (tally[event.deck] ?? 0) + 1 }), {})).map(([deck, count]) => `${deck} ${count}`).join(", ");
  console.log(`ladder:check: ${events.length} events (${counts})`);
  console.log(`  forks: ${config.halfFloorShape.layouts.length} layouts, ${Object.keys(report.stats.fork.trades).length} trades; ${report.stats.fork.sameTradePairs} same-trade pairs in ${report.stats.fork.pairs}; at most ${report.stats.fork.maxPerTradeInRun} of one trade per run`);
  for (const section of report.sections) {
    console.log(`  ${section.errors.length ? "FAIL" : "ok  "} ${section.name}`);
    for (const error of section.errors) console.log(`       - ${error}`);
    for (const warning of section.warnings ?? []) console.log(`       ~ warning: ${warning}`);
  }
  process.exit(report.ok ? 0 : 1);
}
