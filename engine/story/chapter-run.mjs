// The chapter run (framework §8.1): the state machine a Story Mode chapter is played with, the same in the browser, in
// tests and in the simulator. `step(env, state, action) -> { state, log }` is pure (it works on a copy); `log` lists
// what happened for the app to animate; `legalActions` and `describe` are the only things the app asks the rules. A
// run replays identically from (package version, seed, actions).
//
// env = { pkg: indexPackage(raw), catalog: { starterDeck: [cardId], pools: { market: [cardId], equipment: [cardId] } } }
import { applyEffects, receiptCost, scheduleEvent } from "./effects.mjs";
import { aheadOf, continueMove, gateOpen, gateText, jumpTo, kindOf, startMove, storyStopAt } from "./board.mjs";
import { keepActions, keptMove, throwDice, throwablePairs, trivialThrow } from "./dice.mjs";
import { gainXp, levelUpChoice, takePerk } from "./growth.mjs";
import { emptyBoutNext, enqueue, enqueueFirst, idle, runFacts } from "./run-state.mjs";
import { finishScene, sceneChoices } from "./scenes.mjs";
import { boutSetup, bossPreview, endChapter, fileBout } from "./bouts.mjs";
import { settleIous, shopChoice } from "./spaces.mjs";
import { nextRng, pickWeighted } from "./streams.mjs";
import { conditionMet } from "./conditions.mjs";
import { catalogDeals } from "./catalog.mjs";
import { objectiveRole, objectiveStatus, objectiveWatch } from "./objectives.mjs";
import { gambleShares } from "./events.mjs";

const RUN_VERSION = 1;
export { boutSetup, bossPreview };
/** How many spaces a crossroads shows down each branch before you pick (SM2-057). */
export const BRANCH_LOOK = 3;

/**
 * A new chapter run. `carry` is what the arc and the saga bring in: arc flags, the arc's drawn events, world flags,
 * chapters won and arcs complete (for conditions), the Keepsake Desk Item and the kept card (dropped when the catalog no
 * longer deals it: a card kept in an older save), and `retry`: what a lost
 * try of this chapter left for the next one (an XP head start and extra Spare Uniforms, consolation.mjs). `introScene` is
 * a scene of this chapter that plays before the first roll: the perspective switch when an arc hands over to the next
 * lead (saga.mjs arcHandoff); a story stop marked `atStart` plays then too. `eventMix` snapshots a revised event mix for a new run without changing earlier logs.
 */
export function createChapterRun(env, { arcId, chapterId, seed, protagonistTags, carry = {}, replay = carry.eventReplay === true }) {
  const { pkg } = env;
  const chapter = pkg.chapters.get(chapterId);
  const arc = pkg.arcs.get(arcId);
  if (!chapter || !arc || !arc.chapters.includes(chapterId)) throw new Error(`No chapter ${chapterId} in arc ${arcId}`);
  if (!chapter.board) throw new Error(`Chapter ${chapterId} is not playable yet (no board)`);
  const { rules } = pkg;
  const state = {
    version: RUN_VERSION, packageId: pkg.id, packageVersion: pkg.version, arcId, chapterId, protagonistId: arc.protagonistId,
    seed: seed >>> 0 || 1, replay: Boolean(replay), counters: {}, peg: chapter.board.start, lapsDone: 0, rolls: 0, actions: 0,
    ...(carry.outcomeScenes === true ? { outcomeScenes: true } : {}),
    hp: rules.startingHp, maxHp: rules.startingHp, xp: 0, level: 0, levelUps: 0, receipts: rules.startingReceipts,
    tokens: { nudge: 0, reroll: rules.rerolls, pocket: rules.pocketSlots, spareUniform: rules.spareUniforms, offerRerolls: rules.offerRerolls },
    pocket: [], tray: [...rules.startingTray, ...(carry.dice ?? []).filter((id) => id === "d6" || pkg.dice.has(id))], deck: { added: carry.card && catalogDeals(env, carry.card) ? [carry.card] : [], removed: [] }, deskItems: [], perks: [], perksOffered: [],
    modifiers: { xpBonus: 0, receiptBonus: 0, healOnWin: 0, shopDiscount: 0, nextMovePips: 0, lapBonus: 0, boutFocus: 0, opponentHp: 0 },
    flags: [...(carry.arcFlags ?? [])], worldFlags: [...(carry.worldFlags ?? [])], protagonistTags: [...(protagonistTags ?? arc.protagonistTags ?? [])],
    chaptersWon: [...(carry.chaptersWon ?? [])], arcsComplete: [...(carry.arcsComplete ?? [])], arcDrawn: [...(carry.arcDrawn ?? [])],
    seenScenes: [...(carry.seenScenes ?? [])], eventSets: [...(carry.eventSets ?? [])].filter((id) => pkg.eventSets?.has(id)), visited: { [chapter.board.start]: 1 }, passed: {}, tiles: {}, docket: { fights: 0, elites: 0 },
    ...(carry.eventMix ? { eventMix: { ...carry.eventMix } } : {}),
    objective: { progress: 0, done: false }, eventsSeen: [], lapEvents: { drawn: 0, rareSeen: false }, scheduled: [], ious: [], curses: [],
    boutNext: emptyBoutNext(), bouts: [], choices: [], queue: [], move: null, thrown: null, status: "active", consolation: null, headStart: 0,
  };
  // The head start first: it is the XP a lost try kept, so a Keepsake's XP bonus does not grow it.
  applyRetry(env, state, carry.retry);
  if (carry.keepsake && pkg.deskItems.has(carry.keepsake)) applyEffects(env, state, [{ kind: "deskItem.add", id: carry.keepsake }], []);
  if (carry.introScene && chapter.script?.scenes?.[carry.introScene]) enqueue(state, { kind: "scene", scene: carry.introScene, intro: true });
  // A stop marked `atStart` (a case's cold open) plays before the first roll, so nothing is dealt before the story begins.
  for (const stop of chapter.storyStops ?? []) if (stop.atStart && !state.seenScenes.includes(stop.scene)) enqueue(state, { kind: "scene", scene: stop.scene });
  return state;
}

/** A lost try's consolation, carried into the next try: extra Spare Uniforms, and XP that may level up at once. */
function applyRetry(env, state, retry) {
  if (!retry) return;
  state.tokens.spareUniform += retry.spareUniforms ?? 0;
  if (!(retry.xp > 0)) return;
  state.headStart = retry.xp;
  gainXp(env, state, retry.xp, []);
}

const clone = (value) => structuredClone(value);
const sameAction = (a, b) => JSON.stringify(normalise(a)) === JSON.stringify(normalise(b));
const normalise = (action) => Object.fromEntries(Object.entries(action).filter(([, value]) => value !== undefined && value !== false && value !== 0).sort(([a], [b]) => a.localeCompare(b)));

/** Whether the run can afford an option now (its Receipts cost). */
const affordable = (state, option) => receiptCost(option.effects) <= state.receipts;
function originalChoiceBlock(state, option) {
  if (!affordable(state, option)) return "receipts";
  if (option.internal === "rerollOffer" && !(state.tokens.offerRerolls > 0)) return "rerolls";
  return null;
}

/** What prevents a player from taking this choice. A shop purchase must fit before it can charge Receipts. */
export function choiceBlockedReason(env, state, option) {
  if (option.keepOpen && option.deskItem) {
    if (state.deskItems.includes(option.deskItem)) return "desk-item-owned";
    if (state.deskItems.length >= env.pkg.rules.deskItemCap) return "desk-items-full";
  }
  return originalChoiceBlock(state, option);
}

/**
 * What the player may do now. Bout results and scene picks are templates (the app fills `won`/`hpAfter` and the
 * picks); every other action is listed exactly. An empty list means the chapter is over.
 */
export function legalActions(env, state) {
  return listedActions(env, state, (option) => choiceBlockedReason(env, state, option) === null);
}

function listedActions(env, state, canChoose) {
  if (state.status !== "active") return [];
  const pending = state.queue[0];
  if (pending?.kind === "branch") return pending.options.map((to) => ({ type: "branch", to }));
  if (pending?.kind === "scene") return [{ type: "sceneDone", picks: [] }];
  if (pending?.kind === "bout") return [{ type: "boutResult", won: true, hpAfter: state.hp }, { type: "boutResult", won: false, hpAfter: 0 }];
  if (pending?.kind === "choice") return pending.options.map((option, index) => ({ option, index })).filter(({ option }) => canChoose(option)).map(({ index }) => ({ type: "choose", option: index }));
  if (state.thrown) return [...keepActions(env, state), ...(state.tokens.reroll > 0 ? [{ type: "reroll" }] : [])];
  return [...throwablePairs(env, state).map((pair) => ({ type: "roll", pair })), ...state.pocket.map((_, index) => ({ type: "usePocket", index }))];
}

/** Carries the run on until it needs the player: moves resume once nothing is waiting. */
function settle(env, state, log) {
  while (state.status === "active" && !state.queue.length && !state.thrown && state.move) continueMove(env, state, log);
}

function keep(env, state, action, log) {
  const results = state.thrown.results;
  const other = results[1 - action.index];
  if (action.pocket) { state.pocket.push({ die: other.die, steps: other.steps }); log.push({ kind: "pocket", steps: other.steps }); }
  if (action.nudge) state.tokens.nudge -= 1;
  const move = keptMove(state, action);
  state.modifiers.nextMovePips = 0;
  state.thrown = null;
  log.push({ kind: "keep", index: action.index, die: results[action.index].die, move });
  startMove(env, state, move, log);
}

function chooseOption(env, state, pending, index, log) {
  const option = pending.options[index];
  state.choices.push({ source: pending.source, event: pending.event ?? null, label: option.label });
  log.push({ kind: "choice", source: pending.source, label: option.label });
  if (option.internal === "rerollOffer") { state.tokens.offerRerolls -= 1; enqueueFirst(state, levelUpChoice(env, state)); return; }
  if (option.internal === "closeCase") { endChapter(env, state, false, log, settleIous); return; }
  if (option.internal === "retryBoss") {
    state.tokens.spareUniform -= 1;
    state.hp = Math.ceil(state.maxHp / 2);
    // The retry is the same fight going on: the boss keeps the damage it took before the knockout.
    const carried = Number.isInteger(option.opponentHp) ? { opponentHp: option.opponentHp } : {};
    log.push({ kind: "spareUniform", hp: state.hp, ...carried });
    enqueue(state, { kind: "bout", boutKind: "boss", tile: option.tile, attempt: option.attempt, opponentId: option.opponentId, slot: "boss", ...carried });
    return;
  }
  if (option.perk) takePerk(state, option.perk);
  const queuedBefore = state.queue.length;
  // While an event's option resolves, a fight it deals is that event's fight (spaces.mjs boutSlot); never saved.
  if (pending.source === "event" && pending.event) state.resolvingEvent = pending.event;
  applyEffects(env, state, option.effects ?? [], log);
  if (option.gamble) {
    const outcome = pickWeighted(nextRng(state, "gamble"), option.gamble, (entry) => entry.weight ?? 1);
    log.push({ kind: "gamble", label: outcome.label, index: option.gamble.indexOf(outcome), shares: gambleShares(option.gamble) });
    applyEffects(env, state, outcome.effects ?? [], log);
  }
  delete state.resolvingEvent;
  if (option.internal === "jump") jumpTo(env, state, option.to, log);
  if (option.then) enqueueFirst(state, { kind: "choice", source: pending.source, event: pending.event, title: option.then.title ?? pending.title, text: option.then.text, delivery: option.then.delivery ?? pending.delivery, options: option.then.options.filter((entry) => conditionMet(entry.requires, runFacts(env, state))) });
  if (option.keepOpen && state.status === "active") {
    state.tiles[pending.tile] = { ...state.tiles[pending.tile], bought: [...(state.tiles[pending.tile]?.bought ?? []), option.stock] };
    // What the purchase asks for (the card to shred or copy) comes first, then the shop opens again.
    const purchase = state.queue.splice(queuedBefore);
    state.queue.unshift(...purchase, shopChoice(env, state, pending.tile));
  }
  if (pending.source === "event" && !option.then) for (const next of env.pkg.events.get(pending.event)?.next ?? []) scheduleEvent(state, next, log);
}

const ACTIONS = {
  roll(env, state, action, log) {
    state.rolls += 1;
    throwDice(env, state, action.pair, log);
    if (trivialThrow(env, state)) { log.push({ kind: "autoKeep", reason: "Both dice show the same number." }); keep(env, state, { index: 0 }, log); }
  },
  usePocket(env, state, action, log) {
    state.rolls += 1;
    const [die] = state.pocket.splice(action.index, 1);
    const steps = Math.max(1, die.steps + state.modifiers.nextMovePips);
    state.modifiers.nextMovePips = 0;
    log.push({ kind: "usePocket", steps });
    startMove(env, state, { steps }, log);
  },
  reroll(env, state, action, log) { state.tokens.reroll -= 1; throwDice(env, state, state.thrown.pair, log); },
  keep(env, state, action, log) { keep(env, state, action, log); },
  branch(env, state, action, log) { state.queue.shift(); state.move.branch = action.to; log.push({ kind: "branch", to: action.to }); },
  sceneDone(env, state, action, log) {
    const pending = state.queue.shift();
    finishScene(env, state, pending.scene, action.picks ?? [], log);
    if (pending.finish) { endChapter(env, state, pending.finish === "won", log, settleIous); return; }
    if (pending.tile && !pending.vs) gainXp(env, state, env.pkg.rules.xp.storyStop, log);
  },
  choose(env, state, action, log) { const pending = state.queue.shift(); chooseOption(env, state, pending, action.option, log); },
  boutResult(env, state, action, log) { const pending = state.queue.shift(); fileBout(env, state, pending, action, log, settleIous); },
};

/** Plays one action. Throws on an action that is not legal now; the state passed in is never changed. */
export function step(env, state, action) {
  return playAction(env, state, action, legalActions);
}

function playAction(env, state, action, allowedActions) {
  const handler = ACTIONS[action?.type];
  if (!handler) throw new Error(`Unknown action ${JSON.stringify(action)}`);
  if (action.type !== "boutResult" && action.type !== "sceneDone") {
    if (!allowedActions(env, state).some((legal) => sameAction(legal, action))) throw new Error(`Illegal action ${JSON.stringify(action)}`);
  } else if (state.queue[0]?.kind !== (action.type === "boutResult" ? "bout" : "scene")) throw new Error(`Illegal action ${action.type}`);
  const next = clone(state);
  const log = [];
  next.actions += 1;
  handler(env, next, action, log);
  settle(env, next, log);
  objectiveWatch(env, next, log);
  return { state: next, log };
}

/** Replays a run from its start and its action log; the result is the same state every time. */
export function replay(env, start, actions) {
  // Keep replaying old purchases at their original price and stock index, including purchases made with a full case.
  const historicalActions = (runEnv, state) => listedActions(runEnv, state, (option) => originalChoiceBlock(state, option) === null);
  return actions.reduce((state, action) => playAction(env, state, action, historicalActions).state, start);
}

/**
 * What winning the waiting bout would hand over, by name (SM2-127): the Desk Items and perk an elite offers and the
 * cards a pick deals. A dry run of the win on a copy of the run (step never changes the state it is given), so the
 * names are exactly the ones a win deals.
 */
export function winPreview(env, state) {
  if (state.queue[0]?.kind !== "bout") return null;
  const { state: after } = step(env, state, { type: "boutResult", won: true, hpAfter: state.hp, how: "hand" });
  const picks = after.queue.filter((entry) => entry.kind === "choice" && (entry.source === "eliteReward" || entry.source === "offer")).flatMap((entry) => entry.options);
  return {
    deskItems: picks.filter((option) => option.deskItem).map((option) => option.deskItem),
    perks: picks.filter((option) => option.perk).map((option) => option.perk),
    cards: picks.filter((option) => option.card).map((option) => option.card),
  };
}

/** Everything the app shows, computed by the rules: the run strip, the board's spaces as they stand, the decision waiting. */
export function describe(env, state) {
  const chapter = env.pkg.chapters.get(state.chapterId);
  const pending = state.queue[0] ?? null;
  return {
    status: state.status, chapterId: state.chapterId, arcId: state.arcId, protagonistId: state.protagonistId, seed: state.seed,
    strip: { hp: state.hp, maxHp: state.maxHp, xp: state.xp, level: state.level, nextLevelAt: env.pkg.rules.levels[state.level] ?? null, receipts: state.receipts, lap: state.lapsDone + 1, lapsMax: { ...env.pkg.rules.laps, ...chapter.laps }.max, tokens: { ...state.tokens }, pocket: state.pocket.map((entry) => entry.steps), deskItems: [...state.deskItems], deskItemCap: env.pkg.rules.deskItemCap, curses: [...state.curses], ious: state.ious.map((iou) => ({ label: iou.label, dueAt: iou.dueAt })) },
    objective: chapter.objective ? { kind: chapter.objective.kind ?? "collect", label: chapter.objective.label, status: objectiveStatus(env, state), progress: state.objective.progress, count: chapter.objective.count, done: state.objective.done, failed: Boolean(state.objective.failed) } : null,
    gate: { open: gateOpen(env, state), text: gateText(env, state), at: chapter.board.bossGate },
    peg: state.peg,
    spaces: [...chapter.board.tiles.values()].map((tile) => ({ id: tile.id, x: tile.x, y: tile.y, kind: kindOf(env, state, tile.id), wing: tile.wing ?? null, label: state.tiles[tile.id]?.label ?? tile.label ?? null, fresh: state.tiles[tile.id]?.changedOnLap === state.lapsDone + 1, visited: state.visited[tile.id] ?? 0, passed: state.passed[tile.id] ?? 0, story: storyStopAt(env, state, tile.id), goal: objectiveRole(env, state, tile.id), dealsOnPass: (tile.passing ?? []).some((effect) => effect.kind === "event.draw") })),
    pending: describePending(env, state, pending),
    bout: pending?.kind === "bout" ? { ...boutSetup(env, state), named: winPreview(env, state) } : null,
    thrown: state.thrown,
    canRoll: idle(state),
    consolation: state.consolation,
  };
}

/** The decision waiting, with what the app shows beside it: a scene's choices, or the spaces down each branch. */
function describePending(env, state, pending) {
  if (pending?.kind === "scene") return { ...pending, choices: sceneChoices(env, state, pending.scene) };
  if (pending?.kind !== "branch") return pending;
  const ahead = Object.fromEntries(pending.options.map((first) => [first, [first, ...aheadOf(env, state, BRANCH_LOOK - 1, first)].map((id) => ({ id, kind: kindOf(env, state, id) }))]));
  return { ...pending, ahead };
}

/** The printed receipt for a chapter run (framework §6.4), win or loss. */
export function runReceipt(env, state) {
  return {
    caseNumber: `${state.packageId}/${state.chapterId}/${state.seed}`, chapterId: state.chapterId, protagonistId: state.protagonistId, status: state.status,
    rolls: state.rolls, laps: state.lapsDone, spacesVisited: Object.keys(state.visited).length, route: Object.keys(state.visited),
    bouts: state.bouts.map((bout) => ({ ...bout })), level: state.level, levelUps: state.levelUps, perks: [...state.perks],
    events: [...state.eventsSeen], choices: state.choices.length, deskItems: [...state.deskItems], cardsAdded: [...state.deck.added], cardsRemoved: [...state.deck.removed],
    objective: { ...state.objective }, headStart: state.headStart, consolation: state.consolation ? structuredClone(state.consolation) : null,
  };
}

/**
 * The bouts the thrown dice can lead to, for odds measured ahead of the move (app/story/story-odds.ts). Each keep of the
 * throw is dry-run on a copy (step never changes the state it is given), then whatever it stops at on the way: a fork,
 * a space's or an event's choice, a scene; breadth first, at most `depth` stops past the keep and `budget` dry runs in
 * all, so the cost stays a few steps. The plain keeps come first, then the nudged ones: the likeliest landings lead. A
 * keep that also pockets the other die lands where the plain keep does, so it is skipped. Setups only: nothing is played.
 */
export function reachableBouts(env, state, { depth = 3, budget = 30 } = {}) {
  if (state.status !== "active" || !state.thrown || state.queue.length) return [];
  const keeps = keepActions(env, state).filter((action) => !action.pocket).sort((a, b) => Math.abs(a.nudge) - Math.abs(b.nudge));
  const found = [];
  let frontier = keeps.map((action) => ({ from: state, action }));
  let runs = 0;
  for (let level = 0; level <= depth && frontier.length && runs < budget; level += 1) {
    const next = [];
    for (const { from, action } of frontier) {
      if (runs >= budget) break;
      runs += 1;
      const after = step(env, from, action).state;
      if (after.queue[0]?.kind === "bout") found.push(boutSetup(env, after));
      else if (after.status === "active" && !after.thrown) next.push(...legalActions(env, after).filter((each) => each.type !== "boutResult").map((each) => ({ from: after, action: each })));
    }
    frontier = next;
  }
  return found;
}
