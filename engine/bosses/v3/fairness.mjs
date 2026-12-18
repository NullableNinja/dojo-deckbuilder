/**
 * Boss fairness for rules revision 3 (docs/bosses-v3.md §4.6), read from the encounter data alone:
 *
 *   1. No Boss Turn takes a fighter from full HP to K.O. in the unblocked worst case: every strike of the turn (and a
 *      wind-up landing from the turn before) on one fighter, each with the strongest Attack it can reserve from the
 *      encounter's own Arsenal, the Profile's ATK, the phase's bonus, the step's Power and, on the first strike, every
 *      deadline's due Power, against the lowest printed DEF and the fighters' starting HP.
 *   2. A high-pressure turn (worst case at least HIGH_PRESSURE of that HP) has a timely answer: every plan is announced
 *      a whole round ahead, and each strike zone can be Blocked by a starter Defense, or the wind-up can be interrupted
 *      for at most MAX_FAIR_INTERRUPT damage.
 * (Every phase having an answerable step is part of validation: engine/bosses/v3/encounter.mjs.)
 */
import { attackPower } from "../../bots/bots.mjs";

/** The share of a fighter's HP at which a single Boss Turn counts as high pressure. */
const HIGH_PRESSURE = 0.4;
export const MAX_FAIR_INTERRUPT = 8;
const number = (value) => Number.parseInt(String(value ?? 0), 10) || 0;

/** The table every fairness check reads from the dealt data. */
export function fairnessTable(data) {
  const mode = data.definition.modes.find((entry) => entry.id === "dojo-drama");
  const stages = mode.boss.stages;
  const fighters = data.cards.filter((card) => card.cardType === "Character");
  const starterDefenses = data.cards.filter((card) => card.cardType === "Starter" && card.subtype === "Defense");
  return {
    stages: new Map(stages.map((stage) => [stage.id, stage])),
    attacks: data.cards.filter((card) => card.subtype === "Boss Attack"),
    profiles: data.byId,
    fighterHp: mode.startingHp,
    lowestDef: Math.min(...fighters.map((card) => number(card.stats?.DEF))),
    blockable: new Set(starterDefenses.flatMap((card) => (card.zone === "Any" ? ["High", "Mid", "Low"] : [card.zone]))),
  };
}

/** The printed Power a strike step can reach: its named card, else the strongest Arsenal Attack in its zone (or any). */
function stepPower(table, encounter, step) {
  const attacks = encounter.arsenal.map((id) => table.profiles.get(id)).filter((card) => card?.subtype === "Boss Attack");
  const named = attacks.find((card) => card.catalogId === step.card);
  const pool = named ? [named] : attacks.filter((card) => !step.zone || card.zone === step.zone);
  return Math.max(0, ...(pool.length ? pool : attacks).map(attackPower));
}

const zoneOf = (table, encounter, step) => step.zone ?? table.profiles.get(step.card)?.zone ?? "any";

/**
 * The strikes that land in each turn of a phase, as the runtime plays them (engine/bosses/v3/verbs.mjs): a pending
 * wind-up lands first; a wind-up step becomes the pending one only when none is pending, otherwise it strikes at once.
 * The phase's script is walked twice from the wind-up carried in (`pending`), so every turn is seen both with and
 * without a landing. Returns { turns: [[case, ...], ...], pending } (each case a list of strikes; the wind-up carried out).
 */
function landingStrikes(phase, pending = null) {
  const turns = phase.turns.map(() => []);
  for (let pass = 0; pass < 2; pass += 1) phase.turns.forEach((steps, at) => {
    const lands = pending ? [pending] : [];
    let next = null;
    for (const step of steps.filter((entry) => entry.verb === "strike")) {
      if (step.notice && !pending && !next) next = step;
      else lands.push(step.notice ? { ...step, notice: undefined, interrupt: undefined } : step); // struck at once: Block only
    }
    pending = next;
    turns[at].push(lands);
  });
  return { turns, pending };
}

function turnWorstCase(table, encounter, { atk, duePower }, phase, strikes, turn) {
  const damage = strikes.reduce((total, step, index) => total + Math.max(0, stepPower(table, encounter, step) + atk + (phase.attackBonus ?? 0) + (step.power ?? 0) + (index === 0 ? duePower : 0) - table.lowestDef), 0);
  const zones = strikes.map((step) => zoneOf(table, encounter, step));
  const highPressure = damage >= Math.ceil(table.fighterHp * HIGH_PRESSURE);
  const blockable = (zone) => (zone === "any" ? table.blockable.size === 3 : table.blockable.has(zone));
  const answered = strikes.every((step, index) => step.answer !== "none" && (blockable(zones[index]) || (step.notice && step.interrupt <= MAX_FAIR_INTERRUPT)));
  return { phase: phase.id, turn, damage, zones, highPressure, answered };
}

/** Every turn of an encounter, worst case first. */
export function encounterWorstCasesV3(table, encounter) {
  const atk = number(table.profiles.get(encounter.profile)?.stats?.ATK);
  let duePower = 0; let pending = null;
  const turns = encounter.phases.flatMap((phase) => {
    for (const step of phase.start ?? []) if (step.verb === "deadline") duePower += step.due.nextStrikePower;
    const landing = landingStrikes(phase, pending);
    pending = landing.pending;
    return landing.turns.map((cases, turn) => cases.map((strikes) => turnWorstCase(table, encounter, { atk, duePower }, phase, strikes, turn)).reduce((worst, next) => (next.damage > worst.damage ? next : worst)));
  });
  return turns.sort((left, right) => right.damage - left.damage);
}

/** Why an encounter is unfair (empty when it is fair). */
export function fairnessProblemsV3(table, encounter) {
  return encounterWorstCasesV3(table, encounter).flatMap((worst) => {
    const where = `${encounter.id} ${worst.phase} turn ${worst.turn + 1}`;
    const problems = [];
    if (worst.damage >= table.fighterHp) problems.push(`${where}: ${worst.damage} unblocked damage can K.O. a fighter from full HP (${table.fighterHp})`);
    if (worst.highPressure && !worst.answered) problems.push(`${where}: high pressure (${worst.damage}) without a timely answer for ${worst.zones.join(", ")}`);
    return problems;
  });
}
