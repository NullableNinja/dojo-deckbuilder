// The auto policy and the batch simulator (framework §7 and §2.7 --sim). The policy is published and the same one
// Auto-steer will use: keep the die that reaches the objective, then a story stop, then a rest when HP is under half,
// then an event, then treasure, then a fight. Bouts in the simulator are settled by a seeded stand-in model (the real
// odds come from engine bouts in M2a, engine/story/odds.mjs); the board, events and growth are the real rules.
import { CHORE_KINDS } from "./autopilot-presets.mjs";
import { aheadOf, gateOpen, kindOf } from "./board.mjs";
import { createChapterRun, legalActions, step } from "./chapter-run.mjs";
import { boutSetup } from "./bouts.mjs";
import { sceneChoices } from "./scenes.mjs";
import { stream } from "./streams.mjs";
import { receiptCost } from "./effects.mjs";
import { QUIET_EVENT, voiceMix } from "./events.mjs";
import { companionsOf, dieOf } from "./dice.mjs";
import { objectiveAim } from "./objectives.mjs";

/** Simulator bands a demo chapter should land in (framework §2.7; events raised to 8-12 by the M1 review). */
const SIM_BANDS = /* @__PURE__ */ Object.freeze({ rolls: [14, 20], laps: [2, 3], bouts: [3, 4], levelUps: [5, 7], events: [8, 12] });
/** The floors the whole batch must meet: runs that reach the boss gate, and the largest share one event voice may take. */
export const SIM_FLOORS = /* @__PURE__ */ Object.freeze({ reachGate: 0.85, voiceShare: 0.4, lapChanges: 3, thinLapShare: 0.05 });
const MAX_ACTIONS = 1500;
/**
 * The stand-in bout's first-guess odds, used when the run's env carries no calibration: a base per kind, plus 3 points a
 * level and 1 point per HP over the opponent. `env.autoOdds` (content/story/auto-odds.json, fitted to the real engine by
 * scripts/story/auto-odds-fit.mjs) replaces them, with each pairing's offset from its matchup table.
 */
const FIRST_GUESS = Object.freeze({ bases: { fight: 0.72, carbon: 0.7, elite: 0.55, boss: 0.5 }, perLevel: 0.03, perHp: 0.01, matchups: {} });

/** The stand-in bout's win chance for this setup and run (5% to 95%). */
export function simWinChance(odds, setup, state) {
  const { bases, perLevel, perHp, matchups } = odds ?? FIRST_GUESS;
  const offset = matchups?.[`${setup.protagonistId}|${setup.opponentId}|${setup.kind}`] ?? 0;
  return Math.min(0.95, Math.max(0.05, bases[setup.kind] + offset + perLevel * state.level + perHp * (state.hp - setup.opponentHp)));
}

/**
 * The boss is next (its gate is open, or opens when this lap ends: a gate is often the space after the start) and the
 * run is not fit for it: Auto heals before it walks in, at a rest or, with
 * none in reach, at a shop it can pay for (decision S4-12). The open gate itself is left alone: a gate always stops the
 * run, so steering around it only spends turns.
 */
const bossAhead = (env, state) => gateOpen(env, state) || gateOpen(env, { ...state, lapsDone: state.lapsDone + 1 });
const hurtBeforeBoss = (env, state, share) => bossAhead(env, state) && state.hp < state.maxHp * share;
const canBuyMeal = (env, state) => state.receipts >= Math.max(0, env.pkg.rules.shop.heal - (state.modifiers?.shopDiscount ?? 0));

/** How good a space is to land on: the published landing policy (Auto-steer and the simulator). */
export function landingScore(env, state, id) {
  const kind = kindOf(env, state, id);
  const role = objectiveAim(env, state, id);
  if (role === "avoid") return -1;
  if (role) return 9;
  if (kind === "story") return 8;
  if (kind === "rest" && hurtBeforeBoss(env, state, 0.75)) return 8;
  if (kind === "shop" && hurtBeforeBoss(env, state, 0.75) && canBuyMeal(env, state)) return 7;
  if (kind === "rest" && state.hp < state.maxHp / 2) return 7;
  if (kind === "bout" || kind === "elite") return state.hp > state.maxHp * 0.6 ? 6 : 1;
  return { event: 5, treasure: 4, shop: state.receipts >= 5 ? 4 : 2, carbon: state.hp > state.maxHp * 0.6 ? 4 : 1, witness: 4, rest: 3, crossroads: 3, training: 2, key: 4, start: 3, door: 2, shortcut: 2, hazard: 0, "boss-gate": 3 }[kind] ?? 1;
}

function keepScore(env, state, action) {
  const result = state.thrown.results[action.index];
  if (!Number.isFinite(result.steps) && !action.steps) return 4;
  const steps = (action.steps ?? result.steps) + (action.nudge ?? 0);
  const path = aheadOf(env, state, steps);
  return landingScore(env, state, path.at(-1) ?? state.peg) * 10 + (action.pocket ? 1 : 0) - Math.abs(action.nudge ?? 0) * 2;
}

/**
 * A card choice by the card's worth (env.catalog.worth): copying or adding wants the strongest card and never a card
 * worth nothing (taking nothing scores 0), removing wants the weakest. Before this, every card scored alike and Auto
 * took the first, a Bad Habit copied into its opening hand (decision S4-12).
 */
function cardEffectScore(env, effect) {
  const worth = env?.catalog?.worth?.[effect.cardId];
  if (worth === undefined) return 0;
  if (effect.kind === "card.remove") return 1 + Math.max(0, 9 - worth) / 3;
  if (effect.kind === "card.add" || effect.kind === "card.copy") return worth > 0 ? worth / 3 : -2;
  return 0;
}

function optionScore(state, option, env) {
  if (option.internal === "rerollOffer" || option.internal === "closeCase") return -100;
  if (option.internal === "retryBoss") return 100;
  if (option.walkAway) return 0;
  let score = 1;
  for (const effect of option.effects ?? []) {
    if (effect.cardId) score += cardEffectScore(env, effect);
    if (effect.kind === "xp") score += effect.amount / 2;
    if (effect.kind === "hp") score += effect.amount === "full" ? 6 : (state.hp < state.maxHp * 0.6 || (env && hurtBeforeBoss(env, state, 0.85)) ? effect.amount : effect.amount / 3);
    if (effect.kind === "maxHp") score += effect.amount;
    if (effect.kind === "receipts") score += effect.amount / 3;
  }
  return score - receiptCost(option.effects) / 4;
}

/** What a die can come up as, each with its share: a face, a wheel segment's steps or route, or the best face to choose. */
function outcomes(env, id) {
  const die = dieOf(env, id);
  if (die.choose) return [{ choose: die.choose, share: 1 }];
  if (die.type !== "wheel") return die.faces.map((steps) => ({ steps, share: 1 / die.faces.length }));
  const total = die.segments.reduce((sum, segment) => sum + (segment.weight ?? 1), 0);
  return die.segments.flatMap((segment) => {
    const share = (segment.weight ?? 1) / total;
    const { range, to, choose } = segment.move;
    if (range) return Array.from({ length: range[1] - range[0] + 1 }, (_, at) => ({ steps: range[0] + at, share: share / (range[1] - range[0] + 1) }));
    return [to ? { to, share } : { choose, share }];
  });
}

/** How good an outcome is to keep: the score of the space it lands on (the best face, for a choice). */
function outcomeScore(env, state, outcome) {
  const at = (steps) => landingScore(env, state, aheadOf(env, state, steps).at(-1) ?? state.peg);
  if (outcome.to) return 5;
  if (outcome.choose) return Math.max(...Array.from({ length: outcome.choose[1] - outcome.choose[0] + 1 }, (_, index) => at(outcome.choose[0] + index)));
  return at(outcome.steps);
}

/** The expected best keep from throwing a pair (with the tray's companion dice): what the policy picks a pair by. */
export function pairScore(env, state, pair) {
  const thrown = [...pair, ...companionsOf(env, state)].map((index) => outcomes(env, state.tray[index]).map((outcome) => ({ score: outcomeScore(env, state, outcome), share: outcome.share })));
  const expected = (dice, best, share) => (dice.length ? dice[0].reduce((sum, outcome) => sum + expected(dice.slice(1), Math.max(best, outcome.score), share * outcome.share), 0) : best * share);
  return expected(thrown, -Infinity, 1);
}

/** The auto policy: one action for any state (bouts are left to the caller). */
export function autoAction(env, state) {
  const legal = legalActions(env, state);
  const pending = state.queue[0];
  if (pending?.kind === "scene") {
    const picks = sceneChoices(env, state, pending.scene).filter((choice) => !choice.when).slice(0, 1).map((choice) => ({ scene: choice.scene, beat: choice.beat, option: 0 }));
    return { type: "sceneDone", picks };
  }
  if (pending?.kind === "branch") {
    const scored = legal.map((action) => ({ action, score: aheadOf(env, state, 6, action.to).concat(action.to).reduce((sum, id) => sum + landingScore(env, state, id), 0) }));
    return scored.sort((a, b) => b.score - a.score)[0].action;
  }
  if (pending?.kind === "choice") {
    return legal.map((action) => ({ action, score: optionScore(state, pending.options[action.option], env) })).sort((a, b) => b.score - a.score || a.action.option - b.action.option)[0].action;
  }
  if (state.thrown) {
    const keeps = legal.filter((action) => action.type === "keep");
    return keeps.map((action) => ({ action, score: keepScore(env, state, action) })).sort((a, b) => b.score - a.score)[0].action;
  }
  const rolls = legal.filter((action) => action.type === "roll");
  if (rolls.length > 1) return rolls.map((action) => ({ action, score: pairScore(env, state, action.pair) })).sort((a, b) => b.score - a.score)[0].action;
  return legal[0];
}

/**
 * What Auto-roll may do now (framework §7, SM2-147, SM2-148), or null where the rules keep the decision for the player:
 * story scenes, event options, level-ups, shops, rewards, Keepsakes, crossroads, bouts, the pre-roll pick when the tray
 * holds build dice, pocketing, nudges and rerolls are never auto-played. It rolls when the tray has one pair to throw;
 * it keeps a die when the throw leaves one move, or, with `steer`, by the published policy (keepScore: the objective,
 * then a story stop, a rest when HP is low, an event, treasure, a fight). Returns the action and, for a steered keep,
 * the steps and the kind of space it lands on, so the board can say "Auto-steer kept 4 (Rest stop)".
 */
export function autoPlayStep(env, state, { steer = false } = {}) {
  if (state.status !== "active" || state.queue.length) return null;
  const legal = legalActions(env, state);
  if (!state.thrown) {
    const rolls = legal.filter((action) => action.type === "roll");
    return rolls.length === 1 ? { action: rolls[0], steered: null } : null;
  }
  const plain = legal.filter((action) => action.type === "keep" && !action.pocket && !action.nudge);
  const moves = new Map(plain.map((action) => [JSON.stringify(landingOfKeep(env, state, action)), action]));
  if (moves.size === 1) return { action: plain[0], steered: null };
  if (!steer || !plain.length) return null;
  const best = plain.map((action) => ({ action, score: keepScore(env, state, action) })).sort((a, b) => b.score - a.score || a.action.index - b.action.index)[0].action;
  const landing = landingOfKeep(env, state, best);
  return { action: best, steered: { steps: landing.steps, kind: landing.at ? kindOf(env, state, landing.at) : null } };
}

/** Choice sources that tell the story: their choices stay with the player, even on Auto-continue (lead, Dec 22). */
const STORY_SOURCES = /* @__PURE__ */ new Set(["event"]);

/**
 * What Auto-continue also decides ("Auto plays the game, you read the story"; lead, Dec 22), or null where the decision
 * stays with the player. It takes the gameplay stops by the published policy (autoAction): a gameplay choice (level-ups,
 * card picks and removals, shops and other spaces, lap bonuses, rewards) by optionScore, a crossroads by the route's
 * landing scores, and the pair to throw when the tray holds build dice by pairScore. Story scenes and event choices stay
 * with the player; bouts are Auto-continue's own. With `events` (the opt-in "Auto answers events too"), a routine
 * event is taken as well (routineEvent). `decides`: the chore kinds Auto may take (a Story Auto-continue preset's,
 * engine/story/autopilot-presets.mjs; all of them by default, as Steady). `chore` says what was decided, for the board's
 * "Auto took" line.
 */
export function autoChoreStep(env, state, { events = false, decides = CHORE_KINDS } = {}) {
  if (state.status !== "active") return null;
  const pending = state.queue[0];
  if (pending?.kind === "choice" && !decides.includes("choice")) return null;
  if (pending?.kind === "branch" && !decides.includes("branch")) return null;
  if (pending?.kind === "choice" && (!STORY_SOURCES.has(pending.source) || (events && routineEvent(env, pending)))) {
    const action = autoAction(env, state);
    return { action, chore: { kind: "choice", source: pending.source ?? null, option: action.option } };
  }
  if (pending?.kind === "branch") {
    const action = autoAction(env, state);
    return { action, chore: { kind: "branch", to: action.to } };
  }
  if (pending || state.thrown || !decides.includes("pair")) return null;
  const rolls = legalActions(env, state).filter((action) => action.type === "roll");
  if (rolls.length < 2) return null;
  const action = autoAction(env, state);
  return { action, chore: { kind: "pair", pair: action.pair } };
}

const gains = (amount) => typeof amount === "number" && amount >= 0;
const helpsYou = (value) => value === undefined || value >= 0;
const hurtsThem = (value) => value === undefined || value <= 0;
/**
 * The effect kinds an event may carry and still be answered by Auto on the opt-in, each with what makes it harmless
 * (lead's review of #528). An allow-list: a kind not named here, a kind added later included, keeps the event with
 * the player.
 */
const HARMLESS = /* @__PURE__ */ Object.freeze({
  xp: (effect) => gains(effect.amount),
  receipts: (effect) => gains(effect.amount),
  hp: (effect) => gains(effect.amount),
  maxHp: (effect) => gains(effect.amount),
  focus: (effect) => gains(effect.amount),
  "token.add": (effect) => gains(effect.amount ?? 1),
  // A lower opponent HP is the help; every other run modifier helps when it goes up.
  modifier: (effect) => (effect.stat === "opponentHp" ? effect.amount <= 0 : gains(effect.amount)),
  "bout.next": (effect) => (effect.seat === "opponent" ? hurtsThem(effect.hp) && hurtsThem(effect.focus) : helpsYou(effect.hp) && helpsYou(effect.focus)),
  "deskItem.add": (effect, env) => !effect.liability && !(effect.id && env.pkg.deskItems.get(effect.id)?.liability),
  "board.reveal": () => true,
  "curse.clear": () => true,
  "objective.progress": () => true,
});
const harmless = (env) => (effect) => Object.hasOwn(HARMLESS, effect.kind) && HARMLESS[effect.kind](effect, env);
/** An option asks nothing of the player: no gamble, and only harmless effects, in it and in any follow-up it opens. */
const plainOption = (env) => (option) => !option.gamble?.length && (option.effects ?? []).every(harmless(env)) && (option.then?.options ?? []).every(plainOption(env));

/** An event Auto may answer when the player opts in: every option is plain (see HARMLESS). Judged by effect only. */
export function routineEvent(env, pending) {
  if (pending?.kind !== "choice" || pending.source !== "event") return false;
  return pending.options.every(plainOption(env));
}

/** The option the published policy would pick in the choice waiting now (an event's answer to pre-select), or null. */
export function recommendedOption(env, state) {
  const pending = state.queue[0];
  if (state.status !== "active" || pending?.kind !== "choice") return null;
  return autoAction(env, state).option ?? null;
}

/** Where a keep would end along the default route (for comparing keeps; a route move names its target kind). */
function landingOfKeep(env, state, action) {
  const result = state.thrown.results[action.index];
  if (result.to) return { to: result.to.nearest ?? null, at: null, steps: null };
  const steps = (action.steps ?? result.steps) + (action.nudge ?? 0);
  return { at: aheadOf(env, state, steps).at(-1) ?? state.peg, steps };
}

/** The simulator's stand-in bout: a seeded win chance from the bout kind, the pairing, the level and the HP margin (simWinChance). */
export function simBout(env, state) {
  const setup = boutSetup(env, state);
  const rng = stream(state.seed, `sim-bout:${setup.kind}`, state.bouts.length);
  const chance = simWinChance(env.autoOdds, setup, state);
  const won = rng.next() < chance;
  const lost = Math.min(state.hp - 1, Math.max(1, Math.round(setup.opponentHp * (0.25 + rng.next() * 0.4))));
  // A loss leaves the opponent hurt: what a Spare Uniform retry of the boss starts it on.
  const opponentHpAfter = won ? 0 : Math.max(1, Math.round(setup.opponentHp * (0.2 + rng.next() * 0.6)));
  return { type: "boutResult", won, hpAfter: won ? Math.max(1, state.hp - lost) : 0, how: "sim", ...(won ? {} : { opponentHpAfter }) };
}

/** What a level-up offer showed: its perk ids and how many of them help in the fight. */
const offerSeen = (pending) => {
  const perks = pending.options.filter((option) => option.perk);
  return { perks: perks.map((option) => option.perk), boutRelevant: perks.filter((option) => !option.board).length, regular: perks.filter((option) => !option.unlocked).length };
};

/** Plays one chapter to its end with the auto policy. Returns the final state, its action log and its stats. */
export function simulateChapter(env, options) {
  let state = createChapterRun(env, options);
  const start = state;
  const actions = [];
  const offers = [];
  let softLock = false;
  // Laps that dealt events but nothing uncommon or better and no chain's payoff (SM2-070): counted as each lap closes, and the last lap at the end.
  const lapRarity = { events: 0, rare: false };
  let plainLaps = 0;
  // Board changes announced as each new lap began (§3.5, SM2-225): one count per lap after the first.
  const lapChanges = [];
  const closeLap = () => { if (lapRarity.events && !lapRarity.rare) plainLaps += 1; lapRarity.events = 0; lapRarity.rare = false; };
  while (state.status === "active") {
    if (actions.length >= MAX_ACTIONS || !legalActions(env, state).length) { softLock = true; break; }
    const pending = state.queue[0];
    const action = pending?.kind === "bout" ? simBout(env, state) : autoAction(env, state);
    if (pending?.source === "levelUp" && action.type === "choose") offers.push(offerSeen(pending));
    actions.push(action);
    const result = step(env, state, action);
    state = result.state;
    if (result.log.some((entry) => entry.kind === "lap")) lapChanges.push(result.log.filter((entry) => entry.kind === "mutation").length);
    for (const entry of result.log) {
      if (entry.kind === "lap") closeLap();
      if (entry.kind === "event" && entry.event !== QUIET_EVENT.id) { lapRarity.events += 1; if (entry.rarity !== "common" || entry.chained) lapRarity.rare = true; }
    }
  }
  closeLap();
  const repeats = state.eventsSeen.length - new Set(state.eventsSeen).size;
  // Docket bouts: the chapter's fights, its elite and the boss (a Carbon or an event's bout does not use the docket).
  const docket = new Set(state.bouts.filter((bout) => bout.kind !== "carbon" && !(bout.kind === "elite" && !bout.tile)).map((bout) => `${bout.kind}:${bout.tile}`)).size;
  const reachedGate = state.bouts.some((bout) => bout.kind === "boss");
  // A bout the app could not launch: no opponent, or the protagonist against themselves.
  const badOpponents = state.bouts.filter((bout) => !bout.opponentId || bout.opponentId === state.protagonistId).length;
  const voices = state.eventsSeen.map((id) => env.pkg.events.get(id)?.delivery);
  const perkRepeats = state.perksOffered.length - new Set(state.perksOffered).size;
  const thinOffers = offers.filter((offer) => offer.boutRelevant < 2).length;
  const wasted = state.status === "lost" && !state.consolation;
  return { start, state, actions, stats: { rolls: state.rolls, laps: state.lapsDone, bouts: docket, levelUps: state.levelUps, xp: state.xp, events: state.eventsSeen.length, repeats, softLock, badOpponents, reachedGate, won: state.status === "won", voices, perkRepeats, objectiveDone: state.objective.done, offers: offers.length, thinOffers, unlockedOffered: offers.filter((offer) => offer.perks.length > offer.regular).length, wasted, plainLaps, lapsPlayed: state.lapsDone + 1, lapChanges } };
}

/**
 * Plays a chapter from `count` seeds and summarises it: the bands (min, median, max) over the runs that reached the
 * boss gate (a run knocked out earlier is counted in `fellBeforeGate`), repeats, soft-locks, the win rate, the voices of
 * every event met, perk offers (repeats, offers with fewer than two fight perks, stronger versions shown) and lost runs
 * that paid nothing.
 */
export function simulateMany(env, options, count = 200) {
  const runs = Array.from({ length: count }, (_, index) => simulateChapter(env, { ...options, seed: (index + 1) * 7919 }).stats);
  const reached = runs.filter((run) => run.reachedGate);
  const band = (key) => { const values = reached.map((run) => run[key]).sort((a, b) => a - b); return { min: values[0], median: values[Math.floor(values.length / 2)], max: values.at(-1) }; };
  const sum = (key) => runs.reduce((total, run) => total + Number(run[key]), 0);
  return {
    runs: count, reachedGate: reached.length, fellBeforeGate: count - reached.length, reachRate: reached.length / count,
    xpMean: runs.reduce((total, run) => total + run.xp, 0) / count,
    rolls: band("rolls"), laps: band("laps"), bouts: band("bouts"), levelUps: band("levelUps"), xp: band("xp"), events: band("events"),
    repeats: sum("repeats"), badOpponents: sum("badOpponents"), softLocks: sum("softLock"), winRate: sum("won") / count,
    voices: voiceMix(runs.flatMap((run) => run.voices).map((delivery) => ({ delivery }))),
    perkRepeats: sum("perkRepeats"), offers: sum("offers"), thinOffers: sum("thinOffers"), unlockedOffered: sum("unlockedOffered"),
    lost: runs.filter((run) => !run.won).length, wasted: sum("wasted"), objectiveRate: sum("objectiveDone") / count,
    plainLaps: sum("plainLaps"), lapsPlayed: sum("lapsPlayed"),
    lapChanges: lapChangeSummary(runs.flatMap((run) => run.lapChanges)),
  };
}

/** New laps, the median number of board changes each announced, and how many announced fewer than the floor. */
function lapChangeSummary(counts, floor = SIM_FLOORS.lapChanges) {
  const sorted = [...counts].sort((a, b) => a - b);
  return { laps: sorted.length, median: sorted[Math.floor(sorted.length / 2)] ?? 0, thin: sorted.filter((count) => count < floor).length };
}

/** The bands and floors a summary misses (empty when the chapter is in band). */
export function bandFailures(summary, bands = SIM_BANDS, floors = SIM_FLOORS) {
  const failures = [];
  for (const [key, [low, high]] of Object.entries(bands)) if (summary[key].median < low || summary[key].median > high) failures.push(`${key} median ${summary[key].median} is outside ${low}-${high}`);
  if (summary.laps.min < 2) failures.push(`a run reached the gate after ${summary.laps.min} lap(s); every run needs 2`);
  if (summary.reachRate < floors.reachGate) failures.push(`${Math.round(summary.reachRate * 100)}% of runs reached the boss gate; at least ${floors.reachGate * 100}% should`);
  if (summary.voices.topShare > floors.voiceShare) failures.push(`${Math.round(summary.voices.topShare * 100)}% of the events met are ${summary.voices.top}; no voice should be over ${floors.voiceShare * 100}%`);
  if (summary.repeats) failures.push(`${summary.repeats} repeated event(s)`);
  if (summary.perkRepeats) failures.push(`${summary.perkRepeats} perk(s) offered twice in a chapter`);
  if (summary.thinOffers) failures.push(`${summary.thinOffers} level-up offer(s) with fewer than two perks that help in the fight`);
  if (summary.wasted) failures.push(`${summary.wasted} lost run(s) paid no consolation`);
  if (summary.plainLaps) failures.push(`${summary.plainLaps} of ${summary.lapsPlayed} laps dealt no uncommon or better event`);
  if (summary.lapChanges.laps && summary.lapChanges.thin / summary.lapChanges.laps > floors.thinLapShare) failures.push(`${summary.lapChanges.thin} of ${summary.lapChanges.laps} new laps changed fewer than ${floors.lapChanges} spaces on the board`);
  if (summary.softLocks) failures.push(`${summary.softLocks} soft-lock(s)`);
  if (summary.badOpponents) failures.push(`${summary.badOpponents} bout(s) with no opponent, or the protagonist against themselves`);
  return failures;
}

/** The measures a die is judged on (SM2-229): the chapter's win rate, the XP a run earns and how often the goal is done. */
const DIE_MEASURES = /* @__PURE__ */ Object.freeze({ winRate: 0.03, xpMean: 2, objectiveRate: 0.03 });

/**
 * Each die of the package (and a plain d6) added to the starting tray, played over `count` seeds of every chapter given
 * (§3.3): its win rate, mean XP and goal rate, pooled over the chapters so one chapter's noise does not decide. A die
 * that beats another on every measure by more than the margin dominates it; a die must be a trade-off, never strictly
 * better. Returns the per-die measures and the dominated pairs.
 */
export function diceReport(env, chapters, count = 100) {
  const dice = ["d6", ...env.pkg.dice.keys()];
  const measures = Object.fromEntries(dice.map((die) => {
    const summaries = chapters.map((options) => simulateMany(env, { ...options, carry: { ...options.carry, dice: [die] } }, count));
    const mean = (key) => summaries.reduce((sum, summary) => sum + summary[key], 0) / summaries.length;
    return [die, { winRate: mean("winRate"), xpMean: mean("xpMean"), objectiveRate: mean("objectiveRate") }];
  }));
  return { measures, dominated: dominatedDice(measures) };
}

/** The pairs where one die beats another on every measure by more than that measure's margin. */
export function dominatedDice(measures, margins = DIE_MEASURES) {
  const dice = Object.keys(measures);
  const dominated = [];
  for (const better of dice) for (const worse of dice) {
    if (better !== worse && Object.entries(margins).every(([key, margin]) => measures[better][key] > measures[worse][key] + margin)) dominated.push({ better, worse });
  }
  return dominated;
}
