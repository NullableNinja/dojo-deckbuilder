/**
 * Boss encounters, revision 2 (docs/boss-encounter-v2.md): plain data under content/bosses/, validated strictly and read
 * by the V2 Boss game (engine/bosses/boss-v2-game.mjs). Nothing here names a Boss or a card.
 *
 * A roster entry: { profile, stageFit: [stage ids], rotation?, encounters: { [stage id]: encounter id } }. `rotation:
 * false` keeps a Profile out of random draws (a named ladder may still play it) until its tuning is signed off. The stageFit array is
 * the V2 answer to "does this Profile fit this stage?" (the legacy game reads the printed "Stage Fit:" words instead).
 *
 * An encounter: { id, profile, stage, hp?, coopHp?, phases: [phase, ...] }
 *   hp, coopHp: the Boss's HP on this stage (solo, co-op), replacing the Stage card's numbers for revision 2 only. Left
 *   out, the Stage card decides; coopHp left out scales hp by the Stage card's co-op ratio.
 *   phase: { id, name, trigger?, attackBonus?, defenseBonus?, start?: [standing step], turns: [[turn step, ...], ...] }
 *   trigger (every phase but the first): exactly one of
 *     { hpAtMost: n } | { hpFractionAtMost: 0..1 } | { partBroken: part id } | { deadlineFired: deadline id } | { round: n }
 *   Phases move forward only and change at announcement boundaries (stage start and the end of each Boss Turn).
 *   The phase's `turns` repeat in order; each turn is the steps of one Boss Turn (engine/bosses/boss-v2-verbs.mjs).
 */
import { STEP_VERBS, VERBS } from "./boss-v2-verbs.mjs";

const ENCOUNTER_KEYS = new Set(["id", "profile", "stage", "hp", "coopHp", "phases"]);
const PHASE_KEYS = new Set(["id", "name", "trigger", "attackBonus", "defenseBonus", "start", "turns"]);
const TRIGGER_KEYS = ["hpAtMost", "hpFractionAtMost", "partBroken", "deadlineFired", "round"];
const ROSTER_KEYS = new Set(["profile", "stageFit", "rotation", "encounters"]);

const isInt = (value) => Number.isInteger(value);
const unknownKeys = (object, allowed, label) => Object.keys(object ?? {}).filter((key) => !allowed.has(key)).map((key) => `${label}: unknown field "${key}"`);

/** Why a phase trigger is malformed, given the parts and deadlines the encounter starts. */
function triggerErrors(trigger, label, named) {
  const keys = Object.keys(trigger ?? {});
  if (keys.length !== 1 || !TRIGGER_KEYS.includes(keys[0])) return [`${label}: trigger needs exactly one of ${TRIGGER_KEYS.join(", ")}`];
  const [key] = keys; const value = trigger[key];
  if (key === "hpAtMost" || key === "round") return isInt(value) && value > 0 ? [] : [`${label}: ${key} must be a whole number above 0`];
  if (key === "hpFractionAtMost") return typeof value === "number" && value > 0 && value < 1 ? [] : [`${label}: hpFractionAtMost must be between 0 and 1`];
  const pool = key === "partBroken" ? named.parts : named.deadlines;
  return pool.has(value) ? [] : [`${label}: ${key} names ${value}, which no earlier phase starts`];
}

/** Every step's own errors (its verb validates it), where `allowed` lists the verbs this list may use. */
function stepErrors(steps, allowed, label, context) {
  if (!Array.isArray(steps)) return [`${label}: must be a list of steps`];
  return steps.flatMap((step, index) => {
    const where = `${label}[${index}]`;
    if (!allowed.has(step?.verb)) return [`${where}: verb must be one of ${[...allowed].join(", ")}`];
    return VERBS[step.verb].validate(step, context).map((error) => `${where}: ${error}`);
  });
}

/** Every reason a V2 encounter cannot run (empty when it can). `context`: { statusRules } for the status verb. */
export function validateEncounterV2(encounter, context = {}) {
  if (!encounter || typeof encounter !== "object") return ["encounter: not an object"];
  const errors = unknownKeys(encounter, ENCOUNTER_KEYS, `encounter ${encounter.id ?? "?"}`);
  for (const key of ["id", "profile", "stage"]) if (typeof encounter[key] !== "string" || !encounter[key]) errors.push(`encounter: ${key} is required`);
  for (const key of ["hp", "coopHp"]) if (encounter[key] !== undefined && !(isInt(encounter[key]) && encounter[key] >= 10 && encounter[key] <= 200)) errors.push(`encounter ${encounter.id}: ${key} must be 10 to 200`);
  if (!Array.isArray(encounter.phases) || !encounter.phases.length) return [...errors, "encounter: phases are required"];
  const named = { parts: new Set(), deadlines: new Set() };
  encounter.phases.forEach((phase, index) => {
    const label = `${encounter.id} phase ${phase?.id ?? index}`;
    errors.push(...unknownKeys(phase, PHASE_KEYS, label));
    if (typeof phase.id !== "string" || typeof phase.name !== "string") errors.push(`${label}: id and name are required`);
    if (index === 0 && phase.trigger) errors.push(`${label}: the first phase starts the stage and takes no trigger`);
    if (index > 0) errors.push(...triggerErrors(phase.trigger, label, named));
    for (const key of ["attackBonus", "defenseBonus"]) if (phase[key] !== undefined && !(isInt(phase[key]) && phase[key] >= -3 && phase[key] <= 6)) errors.push(`${label}: ${key} must be -3 to 6`);
    errors.push(...stepErrors(phase.start ?? [], new Set(["armorPart", "deadline"]), `${label}.start`, context));
    for (const step of phase.start ?? []) (step.verb === "armorPart" ? named.parts : named.deadlines).add(step.id);
    if (!Array.isArray(phase.turns) || !phase.turns.length) { errors.push(`${label}: at least one turn is required`); return; }
    phase.turns.forEach((turn, at) => {
      if (!Array.isArray(turn) || !turn.length) errors.push(`${label}.turns[${at}]: a turn needs at least one step`);
      else errors.push(...stepErrors(turn, STEP_VERBS, `${label}.turns[${at}]`, context));
    });
  });
  return errors;
}

/** Every reason a V2 roster cannot run against its encounters (empty when it can). */
export function validateRosterV2(roster, encounters) {
  const byId = new Map(encounters.map((encounter) => [encounter.id, encounter]));
  return roster.flatMap((entry, index) => {
    const label = `roster[${index}] ${entry?.profile ?? "?"}`;
    const errors = unknownKeys(entry, ROSTER_KEYS, label);
    if (!Array.isArray(entry.stageFit) || !entry.stageFit.length) errors.push(`${label}: stageFit must list at least one stage`);
    if (entry.rotation !== undefined && typeof entry.rotation !== "boolean") errors.push(`${label}: rotation must be true or false`);
    for (const [stage, id] of Object.entries(entry.encounters ?? {})) {
      const encounter = byId.get(id);
      if (!encounter) errors.push(`${label}: no encounter ${id}`);
      else if (encounter.profile !== entry.profile || encounter.stage !== stage) errors.push(`${label}: encounter ${id} is for ${encounter.profile} on ${encounter.stage}`);
      if (!entry.stageFit?.includes(stage)) errors.push(`${label}: has an encounter for ${stage}, which its stageFit does not list`);
    }
    return errors;
  });
}

/** Does a phase's trigger hold? `facts`: { hp, maxHp, round, brokenParts: [ids], firedDeadlines: [ids] }. */
export function triggerHolds(trigger, facts) {
  if (!trigger) return true;
  if (trigger.hpAtMost !== undefined) return facts.hp <= trigger.hpAtMost;
  if (trigger.hpFractionAtMost !== undefined) return facts.hp <= Math.floor(facts.maxHp * trigger.hpFractionAtMost);
  if (trigger.partBroken !== undefined) return facts.brokenParts.includes(trigger.partBroken);
  if (trigger.deadlineFired !== undefined) return facts.firedDeadlines.includes(trigger.deadlineFired);
  if (trigger.round !== undefined) return facts.round >= trigger.round;
  return false;
}

/** The phase to be in now: the deepest later phase whose trigger holds, never earlier than `current`. */
export function phaseIndexFor(encounter, facts, current = 0) {
  let index = current;
  for (let next = current + 1; next < encounter.phases.length; next += 1) if (triggerHolds(encounter.phases[next].trigger, facts)) index = next;
  return index;
}

/** The steps of a phase's `count`-th Boss Turn (its turns repeat in order). */
export const turnScript = (phase, count) => phase.turns[count % phase.turns.length];
