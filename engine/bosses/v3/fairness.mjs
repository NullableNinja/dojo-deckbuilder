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
import { HIGH_PRESSURE } from "../boss-v2-fairness.mjs";
import { attackPower } from "../../bots/bots.mjs";

export { fairnessTable } from "../boss-v2-fairness.mjs";
export const MAX_FAIR_INTERRUPT = 8;
const number = (value) => Number.parseInt(String(value ?? 0), 10) || 0;

/** The printed Power a strike step can reach: its named card, else the strongest Arsenal Attack in its zone (or any). */
function stepPower(table, encounter, step) {
  const attacks = encounter.arsenal.map((id) => table.profiles.get(id)).filter((card) => card?.subtype === "Boss Attack");
  const named = attacks.find((card) => card.catalogId === step.card);
  const pool = named ? [named] : attacks.filter((card) => !step.zone || card.zone === step.zone);
  return Math.max(0, ...(pool.length ? pool : attacks).map(attackPower));
}

const zoneOf = (table, encounter, step) => step.zone ?? table.profiles.get(step.card)?.zone ?? "any";

/** The strikes that land in each turn of a phase: its own (wind-ups excluded) plus the wind-up from the turn before. */
function landingStrikes(phase) {
  const turns = phase.turns.map((steps) => steps.filter((step) => step.verb === "strike" && !step.notice));
  phase.turns.forEach((steps, at) => { for (const step of steps.filter((entry) => entry.verb === "strike" && entry.notice)) turns[(at + 1) % turns.length].unshift(step); });
  return turns;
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
  let duePower = 0;
  const turns = encounter.phases.flatMap((phase) => {
    for (const step of phase.start ?? []) if (step.verb === "deadline") duePower += step.due.nextStrikePower;
    return landingStrikes(phase).map((strikes, turn) => turnWorstCase(table, encounter, { atk, duePower }, phase, strikes, turn));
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
