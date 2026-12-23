// Boss card trials: proof that a Second Printing Boss Defense, Profile, Stage or Technique runs in a real Boss fight.
// The per-card trials (engine/card-trials.mjs) seat no Boss, so these cards never run there: a Boss card's program
// only answers a Boss host. Here each card plays seeded solo Boss Blitz fights (the Boss Blitz mode, one stage) on the
// real engine, the player on the Master bot:
//   - a Boss Profile is the stage's Boss, on the first stage it fits;
//   - a Boss Stage is the stage played, with the first Profile that fits it;
//   - a Boss Defense or Technique is stacked on top of the Boss's Arsenal deck, on the Rival stage.
// A card passes when it acted in some fight and every fight finished legally (no exception, broken invariant or stuck
// decision). It acted when one of its printed operations ran, or, for an operation the Boss host reads instead of running
// (`descriptiveOnly`: a Stage's stats, a Boss Defense's Guard), when the host applied it: the stage's Boss has the
// printed HP, the Boss's Guard is this card. Its other operations that never ran are listed, as card-trials lists them.
import { loadGameData } from "../../engine/rules-loader.mjs";
import { createSecondPrintingModeGame } from "../../engine/game-factory.mjs";
import { stageFits } from "../../engine/bosses/boss-seat.mjs";
import { difficultyPolicy } from "../../engine/bots/difficulty.mjs";
import { executedOps, operationKey } from "../../engine/effects/effect-program.mjs";
import { plainProgram } from "../../engine/effects/effect-compositions.mjs";

export const BOSS_CARD_TYPES = ["Boss Defense", "Boss Profile", "Boss Stage", "Boss Technique"];
export const BOSS_TRIAL_SEEDS = [3, 11, 29, 41, 53, 67];
const STEP_BUDGET = 6000;
const STACKED_COPIES = 6;
const ladder = (await loadGameData()).definition.modes.find((mode) => mode.id === "dojo-drama").boss;

/** The Profile and stage a card's fight uses; null when no Boss Blitz stage fits it (a Boss of another table). */
export function fightFor(data, card) {
  // A Profile plays on its own Boss rules revision; the other cards on the original rules, with an original Profile.
  const profiles = data.cards.filter((entry) => entry.designType === "Boss Profile" && (entry.bossRevision ?? 1) === 1);
  const fitting = (stage) => profiles.find((profile) => stageFits(profile, stage));
  if (card.designType === "Boss Profile") {
    const stage = ladder.stages.find((entry) => stageFits(card, entry));
    return stage ? { stage, profile: card } : null;
  }
  const stage = card.designType === "Boss Stage" ? ladder.stages.find((entry) => entry.stageFit === card.name) : ladder.stages[0];
  return stage && fitting(stage) ? { stage, profile: fitting(stage) } : null;
}

/** Every printed operation of a program, nested ones included. */
function programOperations(program) {
  const found = [];
  const visit = (value) => {
    if (Array.isArray(value)) { value.forEach(visit); return; }
    if (!value || typeof value !== "object") return;
    if (typeof value.action === "string") found.push(value);
    for (const child of [value.then, value.else, value.effects, value.costs, value.options]) if (child) visit(child);
  };
  visit(program);
  return found;
}

/** One seeded fight; the result says whether it finished legally. */
function bossFight(data, card, { stage, profile }, seed, fighter) {
  const revision = profile.bossRevision ?? 1;
  const game = createSecondPrintingModeGame(data, { seed, mode: "dojo-drama", players: 1, characters: [fighter], strategies: ["balanced"], stagePlan: [stage.id], bossProfiles: [profile.catalogId], ...(revision > 1 ? { bossRevision: revision } : {}) });
  if (card.designType === "Boss Defense" || card.designType === "Boss Technique") {
    for (let copy = 0; copy < STACKED_COPIES; copy += 1) game.boss.deck.push(game.cardInstance(card));
  }
  const bot = difficultyPolicy("master");
  const result = { seed, finished: false, problem: null, hostApplied: false };
  // A Stage's printed stats, read by the host as the stage begins (solo).
  const stats = plainProgram(data.secondPrinting.programs.get(card.catalogId) ?? []).find((op) => op.options?.stageStats)?.options.stageStats;
  if (stats && game.boss.maxHp === stats.hp) result.hostApplied = true;
  try {
    for (let step = 0; step < STEP_BUDGET && game.winner === null; step += 1) {
      game.advanceAutomaticEvents();
      if (game.winner !== null) break;
      const pending = game.pendingChoice;
      if (pending) {
        const preferred = bot.chooseChoice(game, pending)?.optionId;
        if (![preferred, ...pending.options.map((option) => option.id)].some((id) => id !== undefined && game.resolveChoice({ optionId: id }))) { result.problem = `stuck: choice ${pending.kind}`; break; }
      } else {
        const legal = game.getLegalActions(game.activePlayer);
        if (!legal.length || ![bot.chooseAction(game, legal), ...legal].some((action) => action && game.applyAction(action))) { result.problem = `stuck: no accepted action in ${game.phase}`; break; }
      }
      if (game.boss?.guardCard?.catalogId === card.catalogId) result.hostApplied = true;
      const failures = game.checkInvariants();
      if (failures.length) { result.problem = `invariant: ${failures[0]}`; break; }
    }
    result.finished = game.winner !== null;
  } catch (error) {
    result.problem = String(error?.stack ?? error).split("\n").slice(0, 3).join(" | ");
  }
  return result;
}

/** Every seeded fight for one Boss card, and its verdict. */
export function trialBossCard(data, card, seeds = BOSS_TRIAL_SEEDS) {
  const fight = fightFor(data, card);
  if (!fight) return { catalogId: card.catalogId, name: card.name, type: card.designType, verdict: "no fight", reason: "no stage or Profile fits it", unexercised: [] };
  const fighters = data.cards.filter((entry) => entry.cardType === "Character");
  const fights = seeds.map((seed) => bossFight(data, card, fight, seed, fighters[seed % fighters.length]));
  const operations = programOperations(plainProgram(data.secondPrinting.programs.get(card.catalogId) ?? []));
  const hostRead = operations.filter((op) => op.options?.descriptiveOnly === true);
  const ran = operations.filter((op) => executedOps.has(operationKey(card.catalogId, op)));
  const applied = fights.some((entry) => entry.hostApplied);
  const problem = fights.find((entry) => entry.problem) ?? fights.find((entry) => !entry.finished);
  const verdict = problem ? "fail" : ran.length || applied ? "pass" : "never ran";
  const reason = problem ? (problem.problem ?? `seed ${problem.seed} did not finish in ${STEP_BUDGET} decisions`) : "";
  const unexercised = operations.filter((op) => !ran.includes(op) && !(hostRead.includes(op) && applied)).map((op) => `${op.trigger ?? "·"} ${op.action}${op.status ? ` ${op.status}` : ""}`);
  return { catalogId: card.catalogId, name: card.name, type: card.designType, verdict, reason, stage: fight.stage.id, profile: fight.profile.catalogId, unexercised };
}
