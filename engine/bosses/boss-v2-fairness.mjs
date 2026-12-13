/**
 * Boss fairness for rules revision 2 (docs/boss-encounter-v2.md "Fairness"), read from the encounter data alone:
 *
 *   1. No Boss Turn takes a fighter from full HP to K.O. in the unblocked worst case: every strike of the turn lands on
 *      the same fighter, each with the strongest Boss Attack its zone can reserve, the Profile's ATK, the stage's and the
 *      phase's bonus, the step's Power, and (on the first strike) every running deadline's due Power, against the
 *      lowest printed DEF and the lowest max HP of any fighter.
 *   2. Every high-pressure turn (worst case at least HIGH_PRESSURE of that HP) has a timely legal counter: it is
 *      announced a whole round ahead (every plan is) and each of its strike zones can be Blocked by a starter Defense.
 *      Otherwise the encounter must announce a lower-pressure alternative, which revision 2 does not offer yet.
 */
import { attackPower } from "../bots/bots.mjs";

/** The share of a fighter's HP at which a single Boss Turn counts as high pressure. */
export const HIGH_PRESSURE = 0.4;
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

/** The strongest printed Power a strike in `zone` can reserve (any zone, if it names none). */
const strongest = (table, zone) => Math.max(...table.attacks.filter((card) => !zone || card.zone === zone).map(attackPower));

/** One turn's worst case: { phase, turn, damage, zones, highPressure, counter }. */
function turnWorstCase(table, { atk, duePower }, phase, steps, turn) {
  const strikes = steps.filter((step) => step.verb === "strike");
  const damage = strikes.reduce((total, step, index) => total + Math.max(0, strongest(table, step.zone) + atk + (phase.attackBonus ?? 0) + (step.power ?? 0) + (index === 0 ? duePower : 0) - table.lowestDef), 0);
  const zones = strikes.map((step) => step.zone ?? "any");
  const highPressure = damage >= Math.ceil(table.fighterHp * HIGH_PRESSURE);
  const counter = zones.every((zone) => zone === "any" ? table.blockable.size === 3 : table.blockable.has(zone));
  return { phase: phase.id, turn, damage, zones, highPressure, counter };
}

/** Every turn of an encounter, worst case first. */
export function encounterWorstCases(table, encounter) {
  const profile = table.profiles.get(encounter.profile);
  const atk = number(profile?.stats?.ATK) + number(table.stages.get(encounter.stage)?.attackBonus);
  let duePower = 0;
  const turns = encounter.phases.flatMap((phase) => {
    for (const step of phase.start ?? []) if (step.verb === "deadline") duePower += step.due.nextStrikePower;
    return phase.turns.map((steps, turn) => turnWorstCase(table, { atk, duePower }, phase, steps, turn));
  });
  return turns.sort((left, right) => right.damage - left.damage);
}

/** Why an encounter is unfair (empty when it is fair). */
export function fairnessProblems(table, encounter) {
  return encounterWorstCases(table, encounter).flatMap((worst) => {
    const where = `${encounter.id} ${worst.phase} turn ${worst.turn + 1}`;
    const problems = [];
    if (worst.damage >= table.fighterHp) problems.push(`${where}: ${worst.damage} unblocked damage can K.O. a fighter from full HP (${table.fighterHp})`);
    if (worst.highPressure && !worst.counter) problems.push(`${where}: high pressure (${worst.damage}) with no starter Defense for ${worst.zones.join(", ")}`);
    return problems;
  });
}
