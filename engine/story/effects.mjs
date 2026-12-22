// The one effect applier for Story Mode (framework §2.8): beats, events, tiles, perks, Desk Items, objectives and
// rewards all use these `{ kind, ... }` effects. An effect never names a card, fighter or story in code; the IDs it
// carries are content. Effects that need the player's pick (a card from a pool, a card from the deck) queue a choice.
import { gainXp } from "./growth.mjs";
import { nextRng, sampleWeighted, intBetween } from "./streams.mjs";
import { cardPool, clamp, deckChoices, enqueue } from "./run-state.mjs";
import { plantTile, restockShops, revealAhead, setDoor, setTileState, startMove, swapAhead, transformTiles } from "./board.mjs";
import { spaceResolvers } from "./types.mjs";
import { dealEvent } from "./events.mjs";

// These word lists are the vocabulary package-check.mjs and the JSON Schema (scripts/story/story-schema.mjs) check
// content against (§2.7, §2.8): a word added here is a word a writer may use.
/** Effect kinds whose amount is a number (negative = a cost, shown first). */
export const NUMERIC_KINDS = /* @__PURE__ */ Object.freeze(["xp", "receipts", "hp", "maxHp", "focus"]);
/** Where a card added or chosen may go: the run deck, or the next bout's opening hand, deck top or Equipment. */
export const CARD_DESTINATIONS = /* @__PURE__ */ Object.freeze(["deck", "hand", "deckTop", "equipment"]);
export const TOKENS = /* @__PURE__ */ Object.freeze(["nudge", "reroll", "pocket", "spareUniform", "offerRerolls"]);
export const MODIFIERS = /* @__PURE__ */ Object.freeze(["xpBonus", "receiptBonus", "healOnWin", "shopDiscount", "nextMovePips", "lapBonus", "boutFocus", "opponentHp"]);
export const IOU_DUE = /* @__PURE__ */ Object.freeze(["nextBout", "lapStart", "bossGate", "chapterEnd"]);
// A prefix is the flag's lifetime (§4.3): `run.` the chapter, `arc.` the arc; `world.` comes from authored story only.
export const FLAG_PREFIXES = /* @__PURE__ */ Object.freeze(["run.", "arc.", "world."]);

const destination = (effect) => effect.to ?? "deck";

function addCard(state, cardId, to, log) {
  if (to === "deck") state.deck.added.push(cardId);
  else state.boutNext.you[to].push(cardId);
  log.push({ kind: "card", action: "add", cardId, to });
}

/** A pick-one decision over cards, each option applying `make(cardId)`. */
function cardChoice(state, title, cardIds, make, source = "offer") {
  enqueue(state, { kind: "choice", source, title, options: [...cardIds.map((cardId) => ({ label: cardId, card: cardId, effects: [make(cardId)] })), { label: "Take nothing", walkAway: true }] });
}

/** Queues `count` pick-one decisions over the run deck's cards (or `offer` of them, drawn), each applying `make(cardId)`. */
function queueDeckPick(env, state, effect, verb, make) {
  const choices = deckChoices(env, state);
  const offered = effect.offer && effect.offer < choices.length ? sampleWeighted(nextRng(state, "offers"), choices, effect.offer) : choices;
  for (let times = 0; times < (effect.count ?? 1); times += 1) cardChoice(state, `${verb} a card`, offered, make, "deck");
}

// A full desk (the cap, §5.3) or an owned item is logged, never thrown: an older saved purchase log must still replay.
function grantDeskItem(env, state, id, log) {
  if (state.deskItems.length >= env.pkg.rules.deskItemCap || state.deskItems.includes(id)) { log.push({ kind: "deskItem", action: "full", id }); return; }
  state.deskItems.push(id);
  log.push({ kind: "deskItem", action: "add", id });
  applyEffects(env, state, env.pkg.deskItems.get(id).effects ?? [], log);
}

// Liabilities (§5.3: a cost with an upside) come only from an effect that asks for one, never as a plain reward.
const deskItemsOpen = (env, state, effect) => [...env.pkg.deskItems.values()]
  .filter((item) => !state.deskItems.includes(item.id) && !item.liability === !effect.liability && (!effect.tag || (item.tags ?? []).includes(effect.tag)))
  .map((item) => item.id);

const HANDLERS = {
  xp: (env, state, effect, log) => gainXp(env, state, effect.amount, log),
  receipts: (env, state, effect, log) => {
    const gained = effect.amount > 0 ? effect.amount + state.modifiers.receiptBonus : effect.amount;
    state.receipts = Math.max(0, state.receipts + gained);
    log.push({ kind: "receipts", amount: gained, total: state.receipts });
  },
  hp: (env, state, effect, log) => {
    const before = state.hp;
    // Effects outside a bout never knock the run out by themselves (§4.4): HP floors at 1.
    state.hp = effect.amount === "full" ? state.maxHp : clamp(state.hp + effect.amount, 1, state.maxHp);
    log.push({ kind: "hp", amount: state.hp - before, total: state.hp });
  },
  maxHp: (env, state, effect, log) => {
    state.maxHp = Math.max(1, state.maxHp + effect.amount);
    state.hp = clamp(state.hp + Math.max(0, effect.amount), 1, state.maxHp);
    log.push({ kind: "maxHp", amount: effect.amount, total: state.maxHp });
  },
  focus: (env, state, effect, log) => { state.boutNext.you.focus += effect.amount; log.push({ kind: "boutNext", seat: "you", focus: effect.amount }); },
  "card.add": (env, state, effect, log) => {
    const to = destination(effect);
    if (effect.cardId) { for (let times = 0; times < (effect.count ?? 1); times += 1) addCard(state, effect.cardId, to, log); return; }
    const rng = nextRng(state, "offers");
    const pool = cardPool(env, effect.pool);
    if (effect.offer) { cardChoice(state, "Pick a card", sampleWeighted(rng, pool, effect.offer), (cardId) => ({ kind: "card.add", cardId, to })); return; }
    for (let times = 0; times < (effect.count ?? 1); times += 1) addCard(state, rng.pick(pool), to, log);
  },
  "card.remove": (env, state, effect, log) => {
    if (!effect.cardId) { queueDeckPick(env, state, effect, "Remove", (cardId) => ({ kind: "card.remove", cardId })); return; }
    state.deck.removed.push(effect.cardId);
    log.push({ kind: "card", action: "remove", cardId: effect.cardId });
  },
  "card.copy": (env, state, effect, log) => {
    if (!effect.cardId) { queueDeckPick(env, state, effect, "Copy", (cardId) => ({ kind: "card.copy", cardId })); return; }
    addCard(state, effect.cardId, "deck", log);
  },
  "card.fromDeck": (env, state, effect) => queueDeckPick(env, state, effect, "Choose", (cardId) => ({ kind: "card.add", cardId, to: destination(effect) })),
  "deskItem.add": (env, state, effect, log) => {
    if (effect.id) { grantDeskItem(env, state, effect.id, log); return; }
    const open = deskItemsOpen(env, state, effect);
    if (!open.length) { gainXp(env, state, 2, log); return; }
    const rng = nextRng(state, "offers");
    if (effect.offer) { enqueue(state, { kind: "choice", source: "offer", title: "Pick a Desk Item", options: [...sampleWeighted(rng, open, effect.offer).map((id) => ({ label: env.pkg.deskItems.get(id).name, deskItem: id, effects: [{ kind: "deskItem.add", id }] })), { label: "Take nothing", walkAway: true }] }); return; }
    grantDeskItem(env, state, rng.pick(open), log);
  },
  // §3.3 caps nudges (`rules.nudgeCap`); the other tokens have no cap.
  "token.add": (env, state, effect, log) => {
    const amount = effect.amount ?? 1;
    const cap = effect.token === "nudge" ? env.pkg.rules.nudgeCap : Infinity;
    state.tokens[effect.token] = clamp((state.tokens[effect.token] ?? 0) + amount, 0, cap);
    log.push({ kind: "token", token: effect.token, amount, total: state.tokens[effect.token] });
  },
  "dice.add": (env, state, effect, log) => { state.tray.push(effect.die); log.push({ kind: "dice", action: "add", die: effect.die }); },
  modifier: (env, state, effect, log) => { state.modifiers[effect.stat] = (state.modifiers[effect.stat] ?? 0) + effect.amount; log.push({ kind: "modifier", stat: effect.stat, amount: effect.amount }); },
  // Every move, an event's too, goes through the one move() (§3.4, §4.4), so none skips a story stop or the gate.
  move: (env, state, effect, log) => {
    if (effect.to) { startMove(env, state, { to: effect.to }, log); return; }
    const steps = effect.steps ?? intBetween(nextRng(state, "board"), ...(effect.range ?? [1, 6]));
    startMove(env, state, { steps }, log);
  },
  "board.plant": (env, state, effect, log) => plantTile(env, state, effect, log),
  "board.swap": (env, state, effect, log) => swapAhead(env, state, effect, log),
  "board.door": (env, state, effect, log) => setDoor(env, state, effect, log),
  "board.state": (env, state, effect, log) => setTileState(env, state, effect, log),
  "board.reveal": (env, state, effect, log) => revealAhead(env, state, effect, log),
  "board.transform": (env, state, effect, log) => transformTiles(env, state, effect, log),
  "board.restock": (env, state, effect, log) => restockShops(env, state, effect, log),
  "bout.next": (env, state, effect, log) => {
    const seat = state.boutNext[effect.seat === "opponent" ? "opponent" : "you"];
    for (const key of ["hp", "focus"]) if (Number.isFinite(effect[key])) seat[key] += effect[key];
    log.push({ kind: "boutNext", seat: effect.seat, hp: effect.hp, focus: effect.focus });
  },
  // An event's bout defaults to a Carbon, which is off the docket, so events keep the 3-4 bout budget (Appendix D 8).
  "bout.now": (env, state, effect, log) => spaceResolvers.queueBout(env, state, effect.bout ?? "carbon", state.peg, log, { opponentId: effect.opponentId, label: effect.label, eventId: state.resolvingEvent ?? null }),
  iou: (env, state, effect, log) => { state.ious.push({ effects: effect.effects, dueAt: effect.dueAt, label: effect.label ?? "IOU" }); log.push({ kind: "iou", dueAt: effect.dueAt, label: effect.label }); },
  "flag.set": (env, state, effect, log) => { if (!state.flags.includes(effect.flag)) state.flags.push(effect.flag); log.push({ kind: "flag", flag: effect.flag, set: true }); },
  "flag.clear": (env, state, effect, log) => { state.flags = state.flags.filter((flag) => flag !== effect.flag); log.push({ kind: "flag", flag: effect.flag, set: false }); },
  "event.next": (env, state, effect, log) => scheduleEvent(state, effect, log),
  "event.draw": (env, state, effect, log) => dealEvent(env, state, log),
  "curse.add": (env, state, effect, log) => { if (!state.curses.includes(effect.curse)) state.curses.push(effect.curse); log.push({ kind: "curse", curse: effect.curse, added: true }); },
  "curse.clear": (env, state, effect, log) => { state.curses = effect.curse ? state.curses.filter((curse) => curse !== effect.curse) : []; log.push({ kind: "curse", curse: effect.curse ?? "all", added: false }); },
  "objective.progress": (env, state, effect, log) => advanceObjective(env, state, effect.amount ?? 1, log),
};

/** Every effect kind the applier knows. */
export const EFFECT_KINDS = /* @__PURE__ */ Object.freeze(Object.keys(HANDLERS));

/** Puts an event into the deck for later: after `delay` (spaces moved, rolls or laps), when `if` holds then. */
export function scheduleEvent(state, { event, delay = {}, if: condition }, log) {
  state.scheduled.push({ event, dueRoll: state.rolls + (delay.rolls ?? 0), dueLap: state.lapsDone + (delay.laps ?? 0), if: condition ?? null });
  log.push({ kind: "scheduled", event, delay });
}

/** Objective kinds that count steps (spaces landed on, `objective.progress` effects) toward `count`. */
export const COUNTING_KINDS = /* @__PURE__ */ Object.freeze(["collect", "key", "exact"]);

/** Moves a board objective on; its reward effects apply once, when it is done. */
export function advanceObjective(env, state, amount, log) {
  const objective = env.pkg.chapters.get(state.chapterId).objective;
  // Only a counting goal moves by steps; a missed goal never moves again (engine/story/objectives.mjs).
  if (!objective || state.objective.done || state.objective.failed || !COUNTING_KINDS.includes(objective.kind ?? "collect")) return;
  state.objective.progress += amount;
  log.push({ kind: "objective", progress: state.objective.progress, of: objective.count });
  if (state.objective.progress >= objective.count) finishObjective(env, state, log);
}

/** Files the board objective as done (once) and applies its reward effects. */
export function finishObjective(env, state, log) {
  if (state.objective.done) return;
  state.objective.done = true;
  applyEffects(env, state, env.pkg.chapters.get(state.chapterId).objective.reward ?? [], log);
}

/** Applies a list of effects in order. */
export function applyEffects(env, state, effects, log) {
  for (const effect of effects ?? []) {
    const handler = HANDLERS[effect.kind];
    // story:check refuses unknown kinds (§2.7), so one reaching the engine is a bug, not content to skip quietly.
    if (!handler) throw new Error(`Unknown effect kind "${effect.kind}"`);
    handler(env, state, effect, log);
  }
}

/** The receipts an option costs (its negative receipts effects): an option the run cannot afford is not offered. */
export const receiptCost = (effects) => -(effects ?? []).filter((effect) => effect.kind === "receipts" && effect.amount < 0).reduce((sum, effect) => sum + effect.amount, 0);
