// The layered event deck (framework §4.2): the chapter's own pool, its act's and the global pool, mixed by the
// chapter's weights; rarity weights that step up each lap, with a pity rule for one uncommon-or-better a lap; no
// repeats within a chapter, and no act or global event repeated within an arc; chains (`next`) scheduled for later.
import { conditionMet } from "./conditions.mjs";
import { nextRng, pickWeighted } from "./streams.mjs";
import { enqueue, runFacts } from "./run-state.mjs";
import { layerSets } from "./event-sets.mjs";

export const RARITIES = /* @__PURE__ */ Object.freeze(["common", "uncommon", "rare", "legendary"]);
/** The voices an event's setup is delivered in (§4.1); a receipt is the till slip or invoice itself, read off the paper. */
export const DELIVERIES = /* @__PURE__ */ Object.freeze(["night_book", "memo", "sticky_note", "overheard", "cast", "minutes", "bulletin", "narrator_caption", "receipt"]);
export const EVENT_KINDS = /* @__PURE__ */ Object.freeze(["choice", "gamble", "trade", "rest", "shop", "cameo", "challenge", "curse", "cleanse", "board", "bout", "multi"]);

/** The event a quiet space deals when every pool is spent (never a soft-lock). */
export const QUIET_EVENT = /* @__PURE__ */ Object.freeze({ id: "quiet-corridor", title: "A Quiet Corridor", delivery: "night_book", text: [{ delivery: "night_book", text: "Nothing happened here. Noted." }], options: [{ label: "Walk on", effects: [{ kind: "xp", amount: 2 }] }] });

const chapterOf = (env, state) => env.pkg.chapters.get(state.chapterId);

/** The pools a chapter draws from, with their mix weights. */
function poolsFor(env, state) {
  const chapter = chapterOf(env, state);
  const mix = { ...env.pkg.rules.mix, ...chapter.events?.mix, ...state.eventMix };
  const act = chapter.events?.act ?? env.pkg.arcs.get(state.arcId)?.act;
  // The run's active event sets (seasonal or switched on in data) layer on top, at their own weights.
  return layerSets(env.pkg, [{ pool: `chapter:${chapter.id}`, weight: mix.chapter }, { pool: `act:${act}`, weight: mix.act }, { pool: "global", weight: mix.global }], state.eventSets ?? []);
}

/** Whether an event may be dealt now. */
function drawable(env, state, event, facts) {
  if (event.chainOnly || state.eventsSeen.includes(event.id)) return false;
  if (!event.pool.startsWith("chapter:") && state.arcDrawn.includes(event.id)) return false;
  if (event.replayOnly && !state.replay) return false;
  return conditionMet(event.requires, facts);
}

/** A scheduled chain event that is due now and whose condition holds, removed from the schedule. */
function dueChain(env, state, facts) {
  for (const [index, entry] of state.scheduled.entries()) {
    if (entry.dueRoll > state.rolls || entry.dueLap > state.lapsDone) continue;
    state.scheduled.splice(index, 1);
    if (!state.eventsSeen.includes(entry.event) && conditionMet(entry.if, facts)) return env.pkg.events.get(entry.event);
    return dueChain(env, state, facts);
  }
  return null;
}

function rarityWeight(env, state, event) {
  const table = env.pkg.rules.rarityWeights;
  return table[Math.min(state.lapsDone, table.length - 1)][event.rarity ?? "common"] ?? 1;
}

/** Draws the next event: a due chain first, then a pool by the mix, then an event by rarity (pity applied). */
function pickEvent(env, state) {
  const facts = runFacts(env, state);
  const chained = dueChain(env, state, facts);
  if (chained) return { ...chained, chained: true };
  const rng = nextRng(state, "events");
  const pools = poolsFor(env, state).map((entry) => ({ ...entry, events: (env.pkg.pools.get(entry.pool) ?? []).map((id) => env.pkg.events.get(id)).filter((event) => drawable(env, state, event, facts)) })).filter((entry) => entry.events.length && entry.weight > 0);
  if (!pools.length) return QUIET_EVENT;
  // Pity (SM2-070): once a lap has dealt `rules.pityAfter` events with nothing uncommon, the next comes from the pools'
  // uncommon-or-better events (any pool that still has one, by the mix).
  const pityDue = state.lapEvents.drawn >= env.pkg.rules.pityAfter && !state.lapEvents.rareSeen;
  const rarer = (events) => events.filter((event) => (event.rarity ?? "common") !== "common");
  const rarePools = pityDue ? pools.map((entry) => ({ ...entry, events: rarer(entry.events) })).filter((entry) => entry.events.length) : [];
  const { events } = pickWeighted(rng, rarePools.length ? rarePools : pools, (entry) => entry.weight);
  return pickWeighted(rng, events, (event) => rarityWeight(env, state, event));
}

/** The decision an event deals: its visible options (an option whose `requires` fails is not shown). */
export function eventChoice(env, state, event) {
  const facts = runFacts(env, state);
  const options = event.options.map((option, index) => ({ ...option, index })).filter((option) => conditionMet(option.requires, facts));
  return { kind: "choice", source: "event", event: event.id, title: event.title, delivery: event.delivery, text: event.text, rarity: event.rarity ?? "common", options };
}

/** Deals an event onto the queue's next decision and records it as drawn (chapter and arc). */
function drawEvent(env, state, log) {
  const event = pickEvent(env, state);
  if (event.id !== QUIET_EVENT.id) {
    state.eventsSeen.push(event.id);
    if (!event.pool.startsWith("chapter:")) state.arcDrawn.push(event.id);
    state.lapEvents.drawn += 1;
    if ((event.rarity ?? "common") !== "common") state.lapEvents.rareSeen = true;
  }
  log.push({ kind: "event", event: event.id, rarity: event.rarity ?? "common", ...(event.chained ? { chained: true } : {}) });
  return eventChoice(env, state, event);
}

/** Deals the next event as the run's next decision (an event space, a quiet landing, or a space that deals on passing). */
export function dealEvent(env, state, log) { enqueue(state, drawEvent(env, state, log)); }

/**
 * A gamble's odds as the wheel draws them (SM2-073): each outcome's share of the total weight, so the wheel's segments
 * are exactly the odds the engine draws with (pickWeighted on the gamble stream).
 */
export function gambleShares(gamble = []) {
  const total = gamble.reduce((sum, outcome) => sum + Math.max(0, outcome.weight ?? 1), 0) || 1;
  return gamble.map((outcome) => ({ label: outcome.label, share: Math.max(0, outcome.weight ?? 1) / total }));
}

/** How many events use each voice (an event's setup `delivery`), and the largest share any one voice takes. */
export function voiceMix(events) {
  const counts = {};
  for (const event of events) counts[event.delivery] = (counts[event.delivery] ?? 0) + 1;
  const [voice, count] = Object.entries(counts).sort((a, b) => b[1] - a[1])[0] ?? [null, 0];
  return { counts, top: voice, topShare: events.length ? count / events.length : 0 };
}
