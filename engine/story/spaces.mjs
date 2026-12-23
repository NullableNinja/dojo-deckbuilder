// What each space kind does when the peg lands on it, passes it, or enters the Front Desk (framework §3.2). The engine
// knows space kinds and the package's numbers (`rules`); which spaces a board has, and what is pinned to them, is
// content. Decisions are queued as choices in the one option shape ({ label, effects }), so the app shows them all
// the same way.
import { applyEffects, receiptCost } from "./effects.mjs";
import { objectiveAtGate, objectiveLanded, objectiveLapEnded, objectivePassed, objectiveRole } from "./objectives.mjs";
import { dealEvent } from "./events.mjs";
import { gateOpen, gateText, kindOf, storyStopAt, storyStopWaiting, tileOf } from "./board.mjs";
import { cardPool, enqueue } from "./run-state.mjs";
import { nextRng, sampleWeighted } from "./streams.mjs";
import { fileSpaceResolvers } from "./types.mjs";

const chapterOf = (env, state) => env.pkg.chapters.get(state.chapterId);
const walkAway = (label = "Walk away") => ({ label, walkAway: true });

/** Applies and clears the IOUs due at a moment (nextBout, lapStart, bossGate, chapterEnd). */
export function settleIous(env, state, dueAt, log) {
  const due = state.ious.filter((iou) => iou.dueAt === dueAt);
  state.ious = state.ious.filter((iou) => iou.dueAt !== dueAt);
  for (const iou of due) { log.push({ kind: "iouDue", dueAt, label: iou.label }); applyEffects(env, state, iou.effects, log); }
}

// ---------- Bouts ----------

function opponentFor(env, state, boutKind, tile) {
  const bouts = chapterOf(env, state).bouts;
  if (tile?.bout?.opponentId && boutKind === "fight") return tile.bout.opponentId;
  if (boutKind === "boss") return bouts.boss.opponentId;
  const list = boutKind === "carbon" ? bouts.carbons ?? bouts.fights.opponents : bouts.fights.opponents;
  if (boutKind === "elite") return bouts.elite?.opponentId ?? list[state.docket.elites % list.length];
  return boutKind === "carbon" ? nextRng(state, "bouts").pick(list) : list[state.docket.fights % list.length];
}

/**
 * Queues a bout: IOUs due at the next bout settle first, then the bout waits for its result. Every bout, from a space
 * or an event, gets its opponent here (`opponentId` when content names one, else the chapter's lists).
 */
/**
 * A chapter's breather before its boss (`bouts.boss.recover`): a run that reaches the gate hurt is raised to at least
 * `hpAtLeast` of its max HP, so the finale is not lost on the way in. The vs scene carries the story beat; this is the
 * number. Never lowers HP.
 */
function recoverBeforeBoss(state, recover, log) {
  if (!recover?.hpAtLeast) return;
  const floor = Math.ceil(state.maxHp * recover.hpAtLeast);
  if (state.hp >= floor) return;
  log.push({ kind: "bossRecover", from: state.hp, to: floor });
  state.hp = floor;
}

export function queueBout(env, state, boutKind, tileId, log, { opponentId = null, label, eventId = null } = {}) {
  settleIous(env, state, "nextBout", log);
  const tile = tileId ? tileOf(env, state, tileId) : null;
  if (boutKind === "fight") state.docket.fights += 1;
  if (boutKind === "elite") state.docket.elites += 1;
  const slot = boutSlot(state, boutKind, eventId);
  enqueue(state, { kind: "bout", boutKind, tile: tileId, attempt: 0, opponentId: opponentId ?? opponentFor(env, state, boutKind, tile), slot, ...(label ? { label } : {}) });
  log.push({ kind: "boutQueued", bout: boutKind });
}

/**
 * Which fight of the chapter a queued bout is, the same on every run and bounded by the chapter's own content
 * (earnRules.storyReplay.slotShares pays each once in full): an event's fight by its event, the boss, the nth fight or
 * elite on the docket, or the nth Carbon challenge of the lap. Never the board tile: which tile a fight lands on
 * depends on the dice.
 */
function boutSlot(state, boutKind, eventId) {
  if (eventId) return `event:${eventId}`;
  if (boutKind === "boss") return "boss";
  if (boutKind === "fight") return `fight${state.docket.fights}`;
  if (boutKind === "elite") return `elite${state.docket.elites}`;
  // Carbons are off the docket, so the run counts them per lap on their own.
  const key = `lap${state.lapsDone + 1}:${boutKind}`;
  state.slotCounts = { ...(state.slotCounts ?? {}), [key]: (state.slotCounts?.[key] ?? 0) + 1 };
  return `${key}${state.slotCounts[key]}`;
}

function trainingChoice(env) {
  const { hpCost, xp } = env.pkg.rules.training;
  return { kind: "choice", source: "space", space: "training", title: "Training", text: "Spar with the practice dummy.", options: [{ label: "Spar", effects: [{ kind: "hp", amount: -hpCost }, { kind: "xp", amount: xp }] }, walkAway()] };
}

// The docket is 2 fights and 1 elite (§3.6); a fight space past it spars as training instead (§3.2).
function boutSpace(env, state, id, log, boutKind) {
  const bouts = chapterOf(env, state).bouts;
  const room = boutKind === "fight" ? state.docket.fights < (bouts.fights?.count ?? 0) : state.docket.elites < (bouts.elite ? 1 : 0);
  if (room) queueBout(env, state, boutKind, id, log);
  else enqueue(state, trainingChoice(env));
}

// ---------- Shops and closets ----------

/** A shop's stock this lap, drawn once on the shop stream and kept on the space until it restocks. */
function shopStock(env, state, id) {
  const kept = state.tiles[id]?.stock;
  if (kept) return kept;
  const rng = nextRng(state, "shop");
  const prices = env.pkg.rules.shop;
  const discount = state.modifiers.shopDiscount;
  const price = (amount) => Math.max(0, amount - discount);
  const deskItems = [...env.pkg.deskItems.values()].filter((item) => !item.liability && !state.deskItems.includes(item.id)).map((item) => item.id);
  const stock = [
    ...sampleWeighted(rng, cardPool(env, "market"), prices.cards).map((cardId) => ({ label: cardId, card: cardId, effects: [{ kind: "receipts", amount: -price(prices.card) }, { kind: "card.add", cardId }] })),
    ...sampleWeighted(rng, deskItems, 1).map((itemId) => ({ label: env.pkg.deskItems.get(itemId).name, deskItem: itemId, effects: [{ kind: "receipts", amount: -price(prices.deskItem) }, { kind: "deskItem.add", id: itemId }] })),
    { label: "A hot meal", effects: [{ kind: "receipts", amount: -price(prices.heal) }, { kind: "hp", amount: prices.healAmount }] },
    { label: "Shred a card", effects: [{ kind: "receipts", amount: -price(prices.remove) }, { kind: "card.remove" }] },
    { label: "Copy a card", effects: [{ kind: "receipts", amount: -price(prices.copy) }, { kind: "card.copy" }] },
  ].map((option, index) => ({ ...option, stock: index, keepOpen: true }));
  state.tiles[id] = { ...state.tiles[id], stock };
  return stock;
}

/** The shop decision: what is still in stock (and affordable is the run's own check), and Leave. */
export function shopChoice(env, state, id) {
  const bought = state.tiles[id]?.bought ?? [];
  const options = shopStock(env, state, id).filter((option) => !bought.includes(option.stock));
  return { kind: "choice", source: "space", space: "shop", tile: id, title: "Surplus Supply", text: "Prices in Receipts.", options: [...options, walkAway("Leave")] };
}

/** A Carbon challenge (a lap mutation's space, §3.5): an optional bout off the docket that pays a card pick. */
function carbonChoice() {
  return { kind: "choice", source: "space", space: "carbon", title: "Carbon challenge", text: "A carbon copy of a fighter wants a go. Optional: it is off the docket, and a loss costs HP, never the run.", options: [
    { label: "Take the challenge", effects: [{ kind: "bout.now", bout: "carbon" }] },
    walkAway("Not today"),
  ] };
}

function treasureChoice(env, state) {
  const rng = nextRng(state, "offers");
  const deskItems = [...env.pkg.deskItems.values()].filter((item) => !item.liability && !state.deskItems.includes(item.id)).map((item) => item.id);
  const cardId = rng.pick(cardPool(env, "market"));
  const itemId = rng.pick(deskItems);
  const options = [{ label: cardId, card: cardId, effects: [{ kind: "card.add", cardId }] }];
  if (itemId) options.push({ label: env.pkg.deskItems.get(itemId).name, deskItem: itemId, effects: [{ kind: "deskItem.add", id: itemId }] });
  options.push({ label: "Receipts", effects: [{ kind: "receipts", amount: env.pkg.rules.receipts.treasure }] });
  return { kind: "choice", source: "space", space: "treasure", title: "Supply Closet", text: "Take one.", options };
}

// Every rest option lifts curses: the event pool's design cleanses them in G34 and at every rest (Appendix A).
function restChoice(env) {
  const { rules } = env.pkg;
  const cleanse = { kind: "curse.clear" };
  return { kind: "choice", source: "space", space: "rest", title: "Thursday Dinner", text: "Sit down for a minute.", options: [
    { label: "Dinner", effects: [{ kind: "hp", amount: rules.heal.dinner }, cleanse] },
    { label: "Practice Dummy", effects: [{ kind: "xp", amount: rules.dummyXp }, cleanse] },
    { label: "Copy a card", effects: [{ kind: "card.copy" }, cleanse] },
  ] };
}

// No walk-away: a hazard is a small cost with a choice of which (§3.2); the free walk-away is an event rule (§4.1).
function hazardChoice(env, tile) {
  const cost = { ...env.pkg.rules.hazard, ...tile.hazard };
  return { kind: "choice", source: "space", space: "hazard", title: tile.label ?? "Hazard", text: "It costs something either way.", options: [
    { label: `Pay ${cost.hp} HP`, effects: [{ kind: "hp", amount: -cost.hp }] },
    { label: `Pay ${cost.receipts} Receipts`, effects: [{ kind: "receipts", amount: -cost.receipts }] },
  ] };
}

function shortcutChoice(tile) {
  const cost = tile.cost ?? 2;
  return { kind: "choice", source: "space", space: "shortcut", title: tile.label ?? "Pneumatic tube", text: "Ride the tube to the far wing.", options: [
    { label: "Ride the tube", effects: [{ kind: "receipts", amount: -cost }], internal: "jump", to: tile.exit },
    walkAway("Stay"),
  ] };
}

// ---------- Landing, passing and the Front Desk ----------

/**
 * A quiet landing (package.mjs QUIET_LANDINGS: a seen story stop, a story stop not open yet, a closed gate, a witness,
 * a door) deals an event instead of its small flat payout when the package's `rules.eventLandings` lists it.
 */
function quietLanding(env, state, log, outcome, payout) {
  if (!env.pkg.rules.eventLandings.includes(outcome)) return payout;
  dealEvent(env, state, log);
  return [];
}

const LANDING = {
  start: (env, state) => [{ kind: "hp", amount: env.pkg.rules.heal.start }],
  bout: (env, state, id, log) => boutSpace(env, state, id, log, "fight"),
  elite: (env, state, id, log) => boutSpace(env, state, id, log, "elite"),
  // A closed gate costs nothing (§3.2); like other quiet landings it may deal an event instead (§4.2).
  "boss-gate": (env, state, id, log) => {
    if (!gateOpen(env, state)) { log.push({ kind: "gateClosed" }); return quietLanding(env, state, log, "gateClosed", [{ kind: "xp", amount: 1 }]); }
    objectiveAtGate(env, state, log);
    settleIous(env, state, "bossGate", log);
    const boss = chapterOf(env, state).bouts.boss;
    recoverBeforeBoss(state, boss.recover, log);
    if (boss.scene) enqueue(state, { kind: "scene", scene: boss.scene, tile: id, vs: true });
    queueBout(env, state, "boss", id, log);
    return [];
  },
  event: (env, state, id, log) => dealEvent(env, state, log),
  shop: (env, state, id, log) => {
    if (state.tiles[id]?.closedLap === state.lapsDone) { log.push({ kind: "shopClosed", at: id }); return [{ kind: "xp", amount: 1 }]; }
    enqueue(state, shopChoice(env, state, id));
    return [];
  },
  rest: (env, state) => enqueue(state, restChoice(env)),
  training: (env, state) => enqueue(state, trainingChoice(env)),
  story: (env, state, id, log) => {
    const stop = storyStopAt(env, state, id);
    if (storyStopWaiting(env, state, id)) { enqueue(state, { kind: "scene", scene: stop.scene, tile: id }); return []; }
    const seen = stop && state.seenScenes.includes(stop.scene);
    const { xp } = env.pkg.rules;
    return seen ? quietLanding(env, state, log, "storySeen", [{ kind: "xp", amount: xp.storySeen }]) : quietLanding(env, state, log, "storyLocked", [{ kind: "xp", amount: xp.storyLocked }]);
  },
  treasure: (env, state) => enqueue(state, treasureChoice(env, state)),
  carbon: (env, state) => enqueue(state, carbonChoice()),
  hazard: (env, state, id) => enqueue(state, hazardChoice(env, tileOf(env, state, id))),
  crossroads: () => [{ kind: "token.add", token: "nudge" }],
  shortcut: (env, state, id) => enqueue(state, shortcutChoice(tileOf(env, state, id))),
  witness: (env, state, id, log) => quietLanding(env, state, log, "witness", [{ kind: "focus", amount: 1 }, { kind: "xp", amount: env.pkg.rules.xp.witness }]),
  door: (env, state, id, log) => quietLanding(env, state, log, "door", [{ kind: "xp", amount: env.pkg.rules.xp.door }]),
  key: (env, state, id) => [{ kind: "flag.set", flag: tileOf(env, state, id).sets }, { kind: "xp", amount: 1 }],
};

/** The peg lands: the space's own extras (`exact`, `effects`, objective), then what its kind does. */
export function landOn(env, state, id, log, { exact }) {
  const tile = tileOf(env, state, id);
  const kind = kindOf(env, state, id);
  state.visited[id] = (state.visited[id] ?? 0) + 1;
  log.push({ kind: "land", at: id, space: kind });
  if (exact && tile.exact) applyEffects(env, state, tile.exact.effects, log);
  if (tile.effects) applyEffects(env, state, tile.effects, log);
  objectiveLanded(env, state, id, log);
  const immediate = LANDING[kind](env, state, id, log);
  if (Array.isArray(immediate)) applyEffects(env, state, immediate, log);
}

const PASSING = {
  hazard: (env) => [{ kind: "receipts", amount: -env.pkg.rules.receipts.hazardToll }],
  witness: (env) => [{ kind: "xp", amount: env.pkg.rules.xp.witnessPass }],
};

/** The peg passes a space (moves through it with pips left): about a fifth of spaces act on passing. */
export function passOver(env, state, id, log) {
  const tile = tileOf(env, state, id);
  const effects = [...(PASSING[kindOf(env, state, id)]?.(env) ?? []), ...(tile.passing ?? [])];
  if (effects.length) { log.push({ kind: "pass", at: id }); applyEffects(env, state, effects, log); }
  objectivePassed(env, state, id, log);
}

/** Log entries that changed a space (what a mutation is announced for). */
const CHANGES = new Set(["plant", "swap", "transform", "restock", "door", "tileState"]);
const changedSpaces = (entries) => entries.filter((entry) => CHANGES.has(entry.kind) && entry.at !== null).flatMap((entry) => entry.at ?? entry.tiles ?? []);

/**
 * The board changes as a lap begins (§3.5): the chapter's own mutations for this lap, then the package's lap mutations
 * from lap 2 on. Each is announced (a `mutation` entry naming the spaces it changed, which the board stamps) only when it
 * changed something: a shop with no stock does not "restock".
 */
function mutateBoard(env, state, log) {
  const chapter = chapterOf(env, state);
  const lap = state.lapsDone + 1;
  const due = [
    ...(chapter.laps?.mutations ?? []).filter((mutation) => mutation.onLap === lap),
    ...(lap >= 2 && chapter.laps?.defaultMutations !== false ? env.pkg.rules.lapMutations ?? [] : []),
  ];
  for (const mutation of due) {
    const entries = [];
    applyEffects(env, state, mutation.effects, entries);
    const spaces = changedSpaces(entries);
    if (spaces.length) log.push({ kind: "mutation", label: mutation.label, spaces: [...new Set(spaces)] });
    log.push(...entries);
  }
}

/** Entering the Front Desk starts a lap: the lap bonus (twice on an exact landing), lap mutations and IOUs. */
export function enterStart(env, state, log, { exact }) {
  objectiveLapEnded(env, state, log);
  state.lapsDone += 1;
  state.lapEvents = { drawn: 0, rareSeen: false };
  log.push({ kind: "lap", lapsDone: state.lapsDone });
  const { rules } = env.pkg;
  const times = exact ? 2 : 1;
  const heal = (rules.heal.lapBonus + state.modifiers.lapBonus) * times;
  const xp = (rules.xp.lapBonus + state.modifiers.lapBonus) * times;
  enqueue(state, { kind: "choice", source: "lapBonus", title: exact ? "Lap bonus, twice (exact landing)" : "Lap bonus", text: `Lap ${state.lapsDone + 1} begins.`, options: [
    { label: `Heal ${heal}`, effects: [{ kind: "hp", amount: heal }] },
    { label: `+${xp} XP`, effects: [{ kind: "xp", amount: xp }] },
  ] });
  mutateBoard(env, state, log);
  for (const [id, tile] of Object.entries(state.tiles)) if (tile.stock) state.tiles[id] = { ...tile, stock: null, bought: [] };
  settleIous(env, state, "lapStart", log);
}

/** Whether the run can pay an option's Receipts cost. */
export const affordable = (state, option) => receiptCost(option.effects) <= state.receipts;

// ---------- What a space does, for its info sheet (read only) ----------

const quietInfo = (env, outcome, payout) => env.pkg.rules.eventLandings.includes(outcome) ? { does: "event" } : { does: "effects", effects: payout };

/** How a bout space stands: its bout while the chapter's docket has room, else a training spar. */
function boutInfo(env, state, id, boutKind) {
  const bouts = chapterOf(env, state).bouts;
  const room = boutKind === "fight" ? state.docket.fights < (bouts.fights?.count ?? 0) : state.docket.elites < (bouts.elite ? 1 : 0);
  if (!room) return { does: "choice", ...trainingChoice(env), spent: true };
  const tile = tileOf(env, state, id);
  const pinned = boutKind === "fight" ? tile.bout?.opponentId ?? null : boutKind === "elite" ? bouts.elite?.opponentId ?? null : null;
  return { does: "bout", boutKind, opponentId: pinned };
}

const LANDING_INFO = {
  start: (env) => ({ does: "effects", effects: [{ kind: "hp", amount: env.pkg.rules.heal.start }] }),
  bout: (env, state, id) => boutInfo(env, state, id, "fight"),
  elite: (env, state, id) => boutInfo(env, state, id, "elite"),
  "boss-gate": (env, state) => gateOpen(env, state)
    ? { does: "bout", boutKind: "boss", opponentId: chapterOf(env, state).bouts.boss.opponentId }
    : { ...quietInfo(env, "gateClosed", [{ kind: "xp", amount: 1 }]), does: "gateClosed", gate: gateText(env, state) },
  event: () => ({ does: "event" }),
  shop: (env, state, id) => state.tiles[id]?.closedLap === state.lapsDone
    ? { does: "effects", effects: [{ kind: "xp", amount: 1 }], closed: true }
    : { does: "shop", prices: { ...env.pkg.rules.shop }, discount: state.modifiers.shopDiscount },
  rest: (env) => ({ does: "choice", ...restChoice(env) }),
  training: (env) => ({ does: "choice", ...trainingChoice(env) }),
  story: (env, state, id) => {
    const stop = storyStopAt(env, state, id);
    if (storyStopWaiting(env, state, id)) return { does: "scene" };
    const seen = Boolean(stop && state.seenScenes.includes(stop.scene));
    const { xp } = env.pkg.rules;
    return { ...(seen ? quietInfo(env, "storySeen", [{ kind: "xp", amount: xp.storySeen }]) : quietInfo(env, "storyLocked", [{ kind: "xp", amount: xp.storyLocked }])), seen, opensOnLap: stop?.opensOnLap ?? null };
  },
  treasure: (env) => ({ does: "pick", of: ["card", "deskItem"], effects: [{ kind: "receipts", amount: env.pkg.rules.receipts.treasure }] }),
  carbon: () => ({ does: "choice", ...carbonChoice() }),
  hazard: (env, state, id) => ({ does: "choice", ...hazardChoice(env, tileOf(env, state, id)) }),
  crossroads: () => ({ does: "effects", effects: [{ kind: "token.add", token: "nudge" }] }),
  shortcut: (env, state, id) => ({ does: "choice", ...shortcutChoice(tileOf(env, state, id)), exit: tileOf(env, state, id).exit }),
  witness: (env) => quietInfo(env, "witness", [{ kind: "focus", amount: 1 }, { kind: "xp", amount: env.pkg.rules.xp.witness }]),
  door: (env) => quietInfo(env, "door", [{ kind: "xp", amount: env.pkg.rules.xp.door }]),
  key: (env, state, id) => ({ does: "effects", effects: [{ kind: "flag.set", flag: tileOf(env, state, id).sets }, { kind: "xp", amount: 1 }] }),
};

/**
 * What a space does, without touching the run: its kind, what landing on it does now (an effect list, a choice with
 * its options, a bout, an event, a story scene), what passing it does, an exact-landing bonus, its own extras and
 * whether it is a goal space. The board's info sheet prints this (SM2-046, SM2-124); the rules stay here.
 */
export function spaceInfo(env, state, id) {
  const tile = tileOf(env, state, id);
  if (!tile) return null;
  const kind = kindOf(env, state, id);
  const passing = [...(PASSING[kind]?.(env) ?? []), ...(tile.passing ?? [])];
  return {
    id, kind, label: tile.label ?? null, wing: tile.wing ?? null,
    land: LANDING_INFO[kind]?.(env, state, id) ?? { does: "effects", effects: [] },
    extra: tile.effects ?? [],
    // A noticeboard's `event.draw` is not a payout: it halts the peg and deals an event (§4.2), so it shows apart.
    pass: passing.filter((effect) => effect.kind !== "event.draw"),
    passDeals: passing.some((effect) => effect.kind === "event.draw"),
    exact: tile.exact?.effects ?? [],
    objective: objectiveRole(env, state, id),
    visited: state.visited[id] ?? 0, passed: state.passed[id] ?? 0,
    here: state.peg === id,
    lap: kind === "start",
  };
}

// Filed in types.mjs rather than imported: the board and the effects reach these without an import cycle.
fileSpaceResolvers({ landOn, passOver, enterStart, queueBout });
