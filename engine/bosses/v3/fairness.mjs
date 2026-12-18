/**
 * Boss fairness for rules revision 3 (docs/bosses-v3.md §4.6), read from the encounter data alone:
 *
 *   1. No Boss Turn takes a fighter from full HP to K.O. in the unblocked worst case: every strike of the turn (and a
 *      wind-up landing from the turn before) on one fighter, each with the strongest Attack it can still reserve from
 *      the encounter's own Arsenal (a strike with nothing left to reserve never lands), that card's riders as if they
 *      apply (strikeRiders), the Profile's ATK, the phase's bonus, the step's Power and, on the first strike, every
 *      deadline's due Power, against the lowest printed DEF and the fighters' starting HP; a Hit's Wet Floor carries to
 *      the turn's later strikes, and its Crumpled to the next strike that gets past DEF (which spends it). A wind-up
 *      never carries into a new phase: the phase change calls it off.
 *   2. A high-pressure turn (worst case at least HIGH_PRESSURE of that HP) has a timely answer: every plan is announced
 *      a whole round ahead, and each strike zone can be Blocked by a starter Defense, or the wind-up can be interrupted
 *      for at most MAX_FAIR_INTERRUPT damage.
 * (Every phase having an answerable step is part of validation: engine/bosses/v3/encounter.mjs.)
 */
import { fairnessTable as dealtTable, HIGH_PRESSURE } from "../boss-v2-fairness.mjs";
import { attackPower } from "../../bots/bots.mjs";

/** The table every V3 fairness check reads from the dealt data, with the card programs the riders come from and
 * Crumpled's registered cap. */
export const fairnessTable = (data) => ({ ...dealtTable(data), programs: data.secondPrinting?.programs ?? new Map(), crumpledCap: data.secondPrinting?.rules?.caps?.Crumpled ?? Infinity });
export const MAX_FAIR_INTERRUPT = 8;
const arsenalAttacks = (table, encounter) => encounter.arsenal.map((id) => table.profiles.get(id)).filter((card) => card?.subtype === "Boss Attack");
const number = (value) => Number.parseInt(String(value ?? 0), 10) || 0;

/**
 * What a Boss Attack's own program adds in the worst case, read from the dealt programs (never from its name):
 * `power`, a conditional +N Power or Piercing N on its strike, counted as if it applies; `crumpled` and `wetFloor`,
 * the statuses its Hit leaves on the target for the turn's later strikes (Crumpled +1 damage a stack, Wet Floor DEF −1).
 */
export function strikeRiders(table, catalogId) {
  const riders = { power: 0, crumpled: 0, wetFloor: false };
  const walk = (effects, trigger) => {
    for (const effect of effects ?? []) {
      const on = effect.trigger ?? trigger;
      if ((effect.action === "modifyAttackPower" || effect.action === "piercing") && effect.amount > 0) riders.power += effect.amount;
      if (effect.action === "applyStatus" && on === "onHit" && effect.target === "opponent") {
        if (effect.status === "Crumpled") riders.crumpled += effect.amount ?? 1;
        if (effect.status === "Wet Floor") riders.wetFloor = true;
      }
      walk(effect.then, on); walk(effect.else, on);
    }
  };
  walk(table.programs.get(catalogId), null);
  return riders;
}

/** The card a strike reserves from what is left of the Arsenal, as the runtime picks it (verbs.mjs: the named card,
 * else its zone, else any), taking the worst for the player among equals; null when nothing is left to reserve. */
function reserveWorst(table, free, step) {
  const named = free.filter((card) => card.catalogId === step.card);
  const zoned = free.filter((card) => !step.zone || card.zone === step.zone);
  const pool = named.length ? named : zoned.length ? zoned : free;
  return pool.reduce((worst, card) => (!worst || attackPower(card) + strikeRiders(table, card.catalogId).power > attackPower(worst) + strikeRiders(table, worst.catalogId).power ? card : worst), null);
}

const zoneOf = (table, encounter, step) => step.zone ?? table.profiles.get(step.card)?.zone ?? "any";

/**
 * The strikes that land in each turn of a phase, as the runtime plays them (engine/bosses/v3/verbs.mjs): a pending
 * wind-up lands first; a wind-up step becomes the pending one only when none is pending, otherwise it strikes at once.
 * The phase's script is walked twice, so every turn is seen both with and without a landing (a phase starts with
 * none: a new phase calls off a pending wind-up). Returns { turns: [[case, ...], ...] }, each case a list of strikes.
 */
function landingStrikes(phase) {
  let pending = null;
  const turns = phase.turns.map(() => []);
  for (let pass = 0; pass < 2; pass += 1) phase.turns.forEach((steps, at) => {
    const lands = pending ? [pending] : [];
    let next = null;
    for (const step of steps.filter((entry) => entry.verb === "strike")) {
      if (step.notice && !pending && !next) next = step;
      else lands.push(step.notice ? { ...step, notice: undefined, interrupt: undefined } : step); // struck at once: Block only
    }
    pending = next;
    // A wind-up announced this turn holds its card through it; a planned status lands on the fighter before the strikes.
    turns[at].push({ strikes: lands, holds: next, statuses: steps.filter((entry) => entry.verb === "status" && entry.target !== "boss") });
  });
  return { turns };
}

/** One turn's strikes on one fighter, in order, each with the card the Arsenal can still reserve (a strike with none
 * left never lands); a Hit's Wet Floor holds for the turn, its Crumpled until a strike gets past DEF. */
function turnDamage(table, encounter, { atk, duePower }, phase, { strikes, holds, statuses }) {
  const free = arsenalAttacks(table, encounter);
  if (holds) free.splice(free.indexOf(reserveWorst(table, free, holds)), 1);
  let damage = 0; const landed = [];
  const cap = (stacks) => Math.min(stacks, table.crumpledCap ?? Infinity); // the registered status cap
  let crumpled = cap(statuses.filter((step) => step.status === "Crumpled").reduce((total, step) => total + (step.stacks ?? 1), 0));
  let wetFloor = statuses.some((step) => step.status === "Wet Floor");
  for (const step of strikes) {
    const card = reserveWorst(table, free, step);
    if (!card) continue;
    free.splice(free.indexOf(card), 1);
    const riders = strikeRiders(table, card.catalogId);
    const power = attackPower(card) + riders.power + atk + (phase.attackBonus ?? 0) + (step.power ?? 0) + (landed.length ? 0 : duePower);
    // As status-service.mjs strikeDamage: Crumpled adds only to a strike that gets past DEF, and that Hit spends it.
    const base = Math.max(0, power - Math.max(0, table.lowestDef - (wetFloor ? 1 : 0)));
    if (base > 0) { damage += base + crumpled; crumpled = 0; }
    crumpled = cap(crumpled + riders.crumpled); wetFloor ||= riders.wetFloor;
    landed.push(step);
  }
  return { damage, landed };
}

function turnWorstCase(table, encounter, facts, phase, landing, turn) {
  const { damage, landed: strikes } = turnDamage(table, encounter, facts, phase, landing);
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
    // A new phase calls off a wind-up that has not landed (boss-v3-game.mjs announce), so none carries in.
    const landing = landingStrikes(phase);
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
