// Bouts on the board (framework §3.6): what the engine hands the app to launch (`boutSetup`: who, how hard, the seats
// as engine positions, the seed) and how a result is filed back. The bout math that v1 kept in app/story-bouts.ts
// lives here: opponent HP by run level and lap, the elite's difficulty step, the win heal and the pay.
import { hashText, nextRng, sampleWeighted, stream } from "./streams.mjs";
import { applyEffects } from "./effects.mjs";
import { gainXp } from "./growth.mjs";
import { emptyBoutNext, enqueue, enqueueFirst, runDeck } from "./run-state.mjs";
import { consolationFor } from "./consolation.mjs";
import { objectiveBoutLost } from "./objectives.mjs";

export const BOUT_KINDS = /* @__PURE__ */ Object.freeze(["fight", "elite", "boss", "carbon"]);
/** How a bout was settled: on the mat by hand, watched, quick-filed (routine fights only), or by the simulator. */
const BOUT_HOW = /* @__PURE__ */ Object.freeze(["hand", "watched", "quick", "sim"]);
/** How many Desk Items an elite's reward offers, beside one rare perk (SM2-089). */
const ELITE_DESK_ITEMS = 2;

const chapterOf = (env, state) => env.pkg.chapters.get(state.chapterId);
const boutData = (chapter, kind) => (kind === "boss" ? chapter.bouts.boss : kind === "elite" ? chapter.bouts.elite : chapter.bouts.fights) ?? {};

/** A difficulty `steps` rungs up the package's ladder from `base`. */
function stepDifficulty(ladder, base, steps) {
  const at = Math.max(0, ladder.indexOf(base));
  return ladder[Math.min(ladder.length - 1, at + steps)];
}

function difficultyFor(env, chapter, kind) {
  const ladder = env.pkg.rules.difficulties;
  const fights = chapter.bouts.fights?.difficulty ?? ladder[0];
  if (kind === "elite") return chapter.bouts.elite?.difficulty ?? stepDifficulty(ladder, fights, chapter.bouts.elite?.difficultySteps ?? 1);
  if (kind === "boss") return chapter.bouts.boss.difficulty ?? stepDifficulty(ladder, fights, 1);
  return fights;
}

function opponentHpFor(env, state, chapter, kind) {
  const explicit = boutData(chapter, kind).opponentHp;
  const scaling = env.pkg.rules.scaling;
  const base = explicit ?? scaling[kind] + scaling.perLevel * state.level + scaling.perLap * state.lapsDone;
  return Math.max(1, base + state.boutNext.opponent.hp - state.modifiers.opponentHp + curseTotal(env, state, "opponent", "hp"));
}

function curseTotal(env, state, seat, key) {
  return state.curses.reduce((sum, id) => sum + ((env.pkg.curses[id]?.bout?.seat ?? "you") === seat ? env.pkg.curses[id]?.bout?.[key] ?? 0 : 0), 0);
}

const listed = (seat, key, list) => (list.length ? { ...seat, [key]: [...list] } : seat);

/**
 * What a bout pays when it is won, read from the package's numbers (the bout card prints it before you choose): XP by
 * hand or watched, XP when quick-filed, Receipts, and the pick that follows (an elite's Desk Items and rare perk, a
 * Carbon's card).
 */
export function boutPrizes(env, kind) {
  const { rules } = env.pkg;
  const xp = rules.xp[kind] ?? 0;
  return {
    xp, quickXp: kind === "fight" ? Math.floor(xp * rules.quickFile.xpShare) : null, receipts: rules.receipts[kind] ?? 0,
    deskItems: kind === "elite" ? ELITE_DESK_ITEMS : 0, rarePerk: kind === "elite", cards: kind === "carbon" ? 3 : 0,
  };
}

/** A bout described for the app to launch as the protagonist, from a pending bout (queued or previewed). */
function setupFor(env, state, pending) {
  const chapter = chapterOf(env, state);
  const pinned = pending.tile && pending.boutKind === "fight" ? chapter.board.tiles.get(pending.tile)?.bout : null;
  const data = pinned ? { ...boutData(chapter, "fight"), ...pinned } : boutData(chapter, pending.boutKind);
  // A Spare Uniform retry is the same fight going on: the opponent starts on the HP it had at the knockout.
  const opponentMaxHp = opponentHpFor(env, state, chapter, pending.boutKind);
  const opponentHp = Number.isInteger(pending.opponentHp) ? Math.max(1, Math.min(opponentMaxHp, pending.opponentHp)) : opponentMaxHp;
  const next = state.boutNext.you;
  let you = { hp: state.hp, maxHp: state.maxHp, focus: Math.max(0, next.focus + state.modifiers.boutFocus + curseTotal(env, state, "you", "focus")) };
  you = listed(you, "deck", state.deck.added);
  you = listed(you, "remove", state.deck.removed);
  you = listed(you, "hand", next.hand);
  you = listed(you, "deckTop", next.deckTop);
  you = listed(you, "equipment", next.equipment);
  return {
    kind: pending.boutKind, chapterId: state.chapterId, chapterWon: state.chaptersWon.includes(state.chapterId), attempt: pending.attempt, tile: pending.tile, slot: boutSlot(state, pending), protagonistId: state.protagonistId, opponentId: pending.opponentId,
    difficulty: difficultyFor(env, chapter, pending.boutKind), opponentHp, opponentMaxHp, lap: state.lapsDone + 1, level: state.level,
    seed: (stream(state.seed, `bout:${pending.tile ?? "event"}:${hashText(pending.boutKind)}`, pending.attempt + state.bouts.length).next() * 2 ** 31) >>> 0 || 1,
    scene: data.scene ?? null, onWin: data.onWin ?? null, onLoss: data.onLoss ?? null, barks: data.barks ?? [], pinned: Boolean(pinned),
    quickFile: pending.boutKind === "fight" ? { minOdds: env.pkg.rules.quickFile.minOdds } : null, storyLoan: true, prizes: boutPrizes(env, pending.boutKind),
    seats: [you, { hp: opponentHp, maxHp: opponentMaxHp }],
    // A Boss Blitz fight (a Boss profile on one stage, with its encounter: the Classic boards' act elites and the
    // hearing's final bout) instead of a fighter: the protagonist leads a corner of three, the chapter's own fighters
    // joining them (a Boss fight seats a roster of three).
    bossFight: data.bossProfileId ? {
      bossProfileId: data.bossProfileId, stage: data.stage ?? "rival", encounter: data.encounter ?? null,
      corner: (chapter.bouts.fights?.opponents ?? []).filter((id) => id !== state.protagonistId).slice(0, 2),
    } : null,
    // Both decks as the bout deals them (the bout card lists them): the run's deck, and the opponent's starter deck.
    decks: [runDeck(env, state), [...env.catalog.starterDeck]],
  };
}

/**
 * Which fight of the chapter this is, the same on every run (earnRules.storyReplay.slotShares pays each once in full):
 * its lap, its board tile (or, for a fight an event deals, the run's nth such fight) and its kind. A Spare Uniform
 * retry is the same fight going on, so it keeps its slot.
 */
function boutSlot(state, pending) {
  const eventFights = state.bouts.filter((bout) => bout.tile == null && !(bout.attempt > 0)).length - (pending.tile == null && pending.attempt > 0 ? 1 : 0);
  return `lap${state.lapsDone + 1}:${pending.tile ?? `event${eventFights}`}:${pending.boutKind}`;
}

/** The bout waiting at the front of the queue, described for the app to launch as the protagonist. */
export function boutSetup(env, state) {
  const pending = state.queue[0];
  return pending?.kind === "bout" ? setupFor(env, state, pending) : null;
}

/**
 * The chapter's boss bout as it would be dealt if the peg reached the gate now (the run's HP, deck, level and lap): what
 * the boss odds on a level-up are measured against.
 */
export function bossPreview(env, state) {
  const chapter = chapterOf(env, state);
  return setupFor(env, state, { kind: "bout", boutKind: "boss", tile: chapter.board.bossGate, attempt: 0, opponentId: chapter.bouts.boss.opponentId });
}

/** Ends the chapter run (won or lost); IOUs due at the chapter's end settle first, and a loss proposes its consolation. */
export function endChapter(env, state, won, log, settle) {
  settle(env, state, "chapterEnd", log);
  state.status = won ? "won" : "lost";
  state.queue = [];
  state.move = null;
  log.push({ kind: "chapterEnd", won });
  if (won) return;
  state.consolation = consolationFor(env, state);
  log.push({ kind: "consolation", ...state.consolation });
}

function payWin(env, state, kind, how, hpBefore, hpAfter, log) {
  const { rules } = env.pkg;
  const lost = Math.max(0, hpBefore - hpAfter);
  const heal = Math.floor(lost * (rules.winHealShareOfLost + state.modifiers.healOnWin));
  state.hp = Math.min(state.maxHp, Math.max(1, hpAfter) + heal);
  log.push({ kind: "winHeal", amount: heal, total: state.hp });
  const prizes = boutPrizes(env, kind);
  const xp = how === "quick" ? prizes.quickXp : prizes.xp;
  if (xp) gainXp(env, state, xp, log);
  applyEffects(env, state, [{ kind: "receipts", amount: prizes.receipts }], log);
  if (kind === "elite") enqueueReward(state, eliteReward(env, state));
  if (prizes.cards) applyEffects(env, state, [{ kind: "card.add", pool: "market", offer: prizes.cards }], log);
}

/** Queues a reward choice, unless it has nothing left to offer: an empty choice could never be answered. */
function enqueueReward(state, reward) {
  if (reward.options.length) enqueue(state, reward);
}

/**
 * An elite's reward (framework §3.6, SM2-089): two Desk Items to choose from and one rare perk, drawn on the offers
 * stream. Taking the perk counts as a perk pick (its Mastery tags count); a rare offered before but not taken may come back,
 * so only a run with every rare perk taken is offered the Desk Items alone, and one with nothing left to offer gets no reward step at all.
 */
function eliteReward(env, state) {
  const rng = nextRng(state, "offers");
  const items = sampleWeighted(rng, [...env.pkg.deskItems.values()].filter((item) => !item.liability && !state.deskItems.includes(item.id)).map((item) => item.id), ELITE_DESK_ITEMS);
  const perk = pickEliteRare(rng, env, state);
  if (perk) state.perksOffered.push(perk.id);
  const options = items.map((id) => ({ label: env.pkg.deskItems.get(id).name, text: env.pkg.deskItems.get(id).text, deskItem: id, effects: [{ kind: "deskItem.add", id }] }));
  if (perk) options.push({ label: perk.name, text: perk.text, perk: perk.id, effects: perk.effects, board: Boolean(perk.board), tags: perk.tags ?? [], rarity: "rare" });
  return { kind: "choice", source: "eliteReward", title: "Elite beaten: take one", text: "Two Desk Items, or a rare perk.", options };
}

/**
 * The elite's rare perk: one never offered this chapter when there is one, else one offered before but not taken. Only a
 * perk the run has taken is ruled out; a level-up showing a rare (from level 3) must not empty the elite's offer.
 */
function pickEliteRare(rng, env, state) {
  const untaken = [...env.pkg.perks.values()].filter((perk) => perk.rarity === "rare" && !perk.unlock && !state.perks.includes(perk.id));
  const fresh = untaken.filter((perk) => !state.perksOffered.includes(perk.id));
  const pool = fresh.length ? fresh : untaken;
  return pool.length ? rng.pick(pool) : null;
}

/**
 * Files a bout's result into the run: the pay and heal on a win; a Spare Uniform, a boss retry or the end on a loss.
 * `opponentHpAfter` (optional; logs from before it have none) is the opponent's HP when the bout ended: a boss retry on
 * a Spare Uniform starts the boss there, so the boss keeps the damage dealt before the knockout.
 */
export function fileBout(env, state, pending, { won, hpAfter: reported, how = "hand", odds, opponentHpAfter, pay }, log, settle) {
  if (!BOUT_HOW.includes(how)) throw new Error(`Unknown bout result source ${how}`);
  if (how === "quick" && pending.boutKind !== "fight") throw new Error("Only routine fights may be quick-filed");
  if (how === "quick" && !(odds >= env.pkg.rules.quickFile.minOdds)) throw new Error(`A fight is quick-filed only at ${env.pkg.rules.quickFile.minOdds * 100}% odds or better`);
  if (!Number.isInteger(reported) || reported < 0 || reported > state.maxHp) throw new Error(`hpAfter must be a whole number from 0 to ${state.maxHp}`);
  if (opponentHpAfter !== undefined && (!Number.isInteger(opponentHpAfter) || opponentHpAfter < 0)) throw new Error("opponentHpAfter must be a whole number, 0 or more");
  const hpBefore = state.hp;
  // A Boss fight heals between its stages (Boss Blitz): what the run keeps is never more than it brought in.
  const hpAfter = boutData(chapterOf(env, state), pending.boutKind).bossProfileId ? Math.min(reported, hpBefore) : reported;
  const kept = opponentHpAfter === undefined ? {} : { opponentHpAfter };
  state.bouts.push({ kind: pending.boutKind, opponentId: pending.opponentId, tile: pending.tile, attempt: pending.attempt, won: Boolean(won), hpAfter, how, ...kept, ...(pay ? { pay } : {}) });
  state.boutNext = emptyBoutNext();
  log.push({ kind: "boutResult", bout: pending.boutKind, won: Boolean(won), hpAfter });
  if (won && pending.boutKind === "boss") { state.hp = Math.max(1, hpAfter); finishBoss(env, state, true, log, settle); return; }
  if (won) { payWin(env, state, pending.boutKind, how, hpBefore, hpAfter, log); return; }
  const half = Math.ceil(state.maxHp / 2);
  // A lost Carbon halves the run's HP instead of taking the mat's; the goal is judged on what the run is left with.
  const carbonHp = Math.max(1, Math.floor(hpBefore / 2));
  if (pending.boutKind !== "boss") objectiveBoutLost(env, state, pending.boutKind === "carbon" ? carbonHp : hpAfter, log);
  // A Carbon is optional (it never uses the docket): losing one costs half the HP the run had, never a Spare Uniform or the run.
  if (pending.boutKind === "carbon") { state.hp = carbonHp; log.push({ kind: "carbonLost", hp: state.hp }); return; }
  if (pending.boutKind === "boss" && state.tokens.spareUniform > 0) {
    const carried = opponentHpAfter === undefined ? {} : { opponentHp: Math.max(1, opponentHpAfter) };
    const still = opponentHpAfter === undefined ? "" : ", and the boss keeps the damage";
    enqueue(state, { kind: "choice", source: "bossLoss", title: "Knocked down", text: `A Spare Uniform lets the protagonist go again at half HP${still}.`, options: [
      { label: "Put on the Spare Uniform", internal: "retryBoss", attempt: pending.attempt + 1, opponentId: pending.opponentId, tile: pending.tile, ...carried },
      { label: "Close the case", internal: "closeCase" },
    ] });
    queueBossScene(env, state, false);
    return;
  }
  if (pending.boutKind !== "boss" && state.tokens.spareUniform > 0) {
    state.tokens.spareUniform -= 1;
    state.hp = half;
    log.push({ kind: "spareUniform", hp: half });
    return;
  }
  if (pending.boutKind === "boss") finishBoss(env, state, false, log, settle);
  else endChapter(env, state, false, log, settle);
}

/** New runs play the authored aftermath before the receipt or the Spare Uniform choice. */
function queueBossScene(env, state, won, finish) {
  const chapter = chapterOf(env, state);
  const scene = won ? chapter.bouts.boss.onWin : chapter.bouts.boss.onLoss;
  if (!state.outcomeScenes || !scene || !chapter.script?.scenes?.[scene]) return false;
  enqueueFirst(state, { kind: "scene", scene, outcome: won ? "won" : "lost", ...(finish ? { finish } : {}) });
  return true;
}

function finishBoss(env, state, won, log, settle) {
  const outcome = won ? "won" : "lost";
  if (!queueBossScene(env, state, won, outcome)) endChapter(env, state, won, log, settle);
}
