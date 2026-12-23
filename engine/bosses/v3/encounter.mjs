/**
 * Boss encounters, rules revision 3 (docs/bosses-v3.md): plain data, validated strictly. Nothing here names a Boss or
 * a card.
 *
 * An encounter: { id, profile, stage, hp, coopHp?, composure, arsenal: [catalog ID, ...], phases: [phase, ...] }
 *   hp, coopHp   the Boss's HP on this stage (solo, co-op); coopHp left out is round(hp × 1.4)
 *   composure    the Boss's pips (§4.2)
 *   arsenal      the Boss's own signature cards: Boss Attacks (at least one) and the Boss Defenses its Guards use
 *   phase        { id, name, trigger?, attackBonus?, defenseBonus?, start?: [standing step], turns: [[step, ...], ...] }
 *                trigger as revision 2 (engine/bosses/boss-v2-encounter.mjs), or { anyOf: [2-3 such triggers] } (the
 *                first that holds starts the phase: "the deadline fires or 50% HP"); bonuses -1..2; each turn 1-3 steps with
 *                at most 2 strikes; every phase has at least one answerable step
 * `validateEncounterV3(encounter, context)` reads the data alone; `arsenalErrors(encounter, byId)` checks the Arsenal
 * against the dealt cards.
 */
import { triggerHolds as singleTriggerHolds, turnScript } from "../boss-v2-encounter.mjs";
import { STANDING_VERBS, STEP_VERBS, VERBS } from "./verbs.mjs";

export { turnScript };

const ENCOUNTER_KEYS = new Set(["id", "profile", "stage", "hp", "coopHp", "composure", "arsenal", "phases", "stageHeal", "stagePatch"]);
const PHASE_KEYS = new Set(["id", "name", "trigger", "attackBonus", "defenseBonus", "start", "turns"]);
const TRIGGER_KEYS = ["hpAtMost", "hpFractionAtMost", "partBroken", "deadlineFired", "round"];
export const COOP_HP_RATIO = 1.4;
const MAX_STEPS = 3;
// Two posted strikes a turn on every tier: one strike a turn never threatened a three-fighter team at any Power the
// fairness check allows (docs/bosses-v3.md §4.4, docs/decisions/bosses-v3-tuning.md).
const MAX_STRIKES = 2;

const isInt = (value) => Number.isInteger(value);
const between = (value, low, high) => isInt(value) && value >= low && value <= high;
const unknownKeys = (object, allowed, label) => Object.keys(object ?? {}).filter((key) => !allowed.has(key)).map((key) => `${label}: unknown field "${key}"`);

// `anyOf` exists for phases the design starts on two triggers: with only the HP one, a fired, non-repeating deadline
// left the Boss with no clock pressure until half HP (Codex review of #108, docs/decisions/bosses-v3-content.md).
function triggerErrors(trigger, label, named) {
  if (trigger && Object.hasOwn(trigger, "anyOf")) {
    const { anyOf, ...rest } = trigger;
    if (Object.keys(rest).length || !Array.isArray(anyOf) || anyOf.length < 2 || anyOf.length > 3) return [`${label}: anyOf needs 2 or 3 triggers and nothing beside it`];
    return anyOf.flatMap((alternative) => (alternative && Object.hasOwn(alternative, "anyOf") ? [`${label}: anyOf cannot nest`] : singleTriggerErrors(alternative, label, named)));
  }
  return singleTriggerErrors(trigger, label, named);
}

function singleTriggerErrors(trigger, label, named) {
  const keys = Object.keys(trigger ?? {});
  if (keys.length !== 1 || !TRIGGER_KEYS.includes(keys[0])) return [`${label}: trigger needs exactly one of ${TRIGGER_KEYS.join(", ")}`];
  const [key] = keys; const value = trigger[key];
  if (key === "hpAtMost" || key === "round") return isInt(value) && value > 0 ? [] : [`${label}: ${key} must be a whole number above 0`];
  if (key === "hpFractionAtMost") return typeof value === "number" && value > 0 && value < 1 ? [] : [`${label}: hpFractionAtMost must be between 0 and 1`];
  const pool = key === "partBroken" ? named.parts : named.deadlines;
  return pool.has(value) ? [] : [`${label}: ${key} names ${value}, which no earlier phase starts`];
}

function stepErrors(steps, allowed, label, context) {
  if (!Array.isArray(steps)) return [`${label}: must be a list of steps`];
  return steps.flatMap((step, index) => {
    const where = `${label}[${index}]`;
    if (!allowed.has(step?.verb)) return [`${where}: verb must be one of ${[...allowed].join(", ")}`];
    return VERBS[step.verb].validate(step, context).map((error) => `${where}: ${error}`);
  });
}

function turnErrors(turn, label, context) {
  if (!Array.isArray(turn) || !turn.length || turn.length > MAX_STEPS) return [`${label}: a turn has 1 to ${MAX_STEPS} steps`];
  const errors = stepErrors(turn, STEP_VERBS, label, context);
  if (turn.filter((step) => step?.verb === "strike").length > MAX_STRIKES) errors.push(`${label}: at most ${MAX_STRIKES} strikes a turn`);
  return errors;
}

/** Can a player always answer something in this phase (§4.3)? A Blockable strike or a Guard in its turns: a part breaks
 * and a deadline runs out of delays, so a standing step alone cannot keep Composure crackable. */
const answerable = (phase) => (phase.turns ?? []).flat().some((step) => step?.verb === "guardUp" || (step?.verb === "strike" && step.answer !== "none"));

function phaseErrors(phase, index, encounter, named, context) {
  const label = `${encounter.id} phase ${phase?.id ?? index}`;
  const errors = unknownKeys(phase, PHASE_KEYS, label);
  if (typeof phase?.id !== "string" || typeof phase?.name !== "string") errors.push(`${label}: id and name are required`);
  if (index === 0 && phase?.trigger) errors.push(`${label}: the first phase starts the stage and takes no trigger`);
  if (index > 0) errors.push(...triggerErrors(phase?.trigger, label, named));
  // §4.4 limits a phase to -1..+2: revision 2 allowed ±3 and reached +6 through stacking.
  for (const key of ["attackBonus", "defenseBonus"]) if (phase?.[key] !== undefined && !between(phase[key], -1, 2)) errors.push(`${label}: ${key} must be -1 to 2`);
  errors.push(...stepErrors(phase?.start ?? [], STANDING_VERBS, `${label}.start`, context));
  for (const step of phase?.start ?? []) (step.verb === "armorPart" ? named.parts : named.deadlines).add(step.id);
  if (!Array.isArray(phase?.turns) || !phase.turns.length) return [...errors, `${label}: at least one turn is required`];
  phase.turns.forEach((turn, at) => errors.push(...turnErrors(turn, `${label}.turns[${at}]`, context)));
  errors.push(...windupTurnErrors(phase, label));
  if (!answerable(phase)) errors.push(`${label}: needs at least one answerable step`);
  return errors;
}

/**
 * A wind-up lands at the start of the next Boss Turn of its phase, beside that turn's own strikes, and holds its card
 * until then (a new phase calls it off). So the turn after it may post at most one strike (two strikes in all, as every
 * turn), and no strike from the wind-up on (the rest of its turn, then the next) may name the held card: the runtime
 * could not reserve it and would quietly drop the step (stack review P5). A one-turn script wraps onto the wind-up
 * itself; that step is the wind-up, not a second strike.
 */
function windupTurnErrors(phase, label) {
  return phase.turns.flatMap((turn, at) => {
    const steps = Array.isArray(turn) ? turn : [];
    const windupAt = steps.findIndex((step) => step?.verb === "strike" && step.notice);
    if (windupAt < 0) return [];
    const windup = steps[windupAt];
    const nextAt = (at + 1) % phase.turns.length;
    const later = steps.slice(windupAt + 1).filter((step) => step?.verb === "strike").map((step) => ({ step, where: `${label}.turns[${at}]` }));
    const next = (phase.turns[nextAt] ?? []).filter((step) => step?.verb === "strike" && step !== windup).map((step) => ({ step, where: `${label}.turns[${nextAt}]` }));
    const errors = next.length > 1 ? [`${label}.turns[${nextAt}]: the turn after a wind-up posts at most one strike beside its landing (it posts ${next.length})`] : [];
    for (const { step, where } of [...later, ...next]) if (windup.card && step.card === windup.card) errors.push(`${where}: a strike names ${windup.card}, which the wind-up holds until it lands; name another card`);
    return errors;
  });
}

/** Every reason a V3 encounter cannot run (empty when it can). `context`: { statusRules } for the status verb. */
const PATCH_TEXT = ["prompt", "teamBreakLabel", "patchLabel", "teamBreakWhy", "patchWhy"];
/** The coach's call's terms (engine/bosses/v3/break-call.mjs): whole HP amounts and the plain words it shows. */
function stagePatchErrors(patch, where) {
  if (!patch || typeof patch !== "object") return [`${where} must be an object`];
  const errors = unknownKeys(patch, new Set(["hp", "othersHeal", "bodyWorth", ...PATCH_TEXT]), where);
  if (!between(patch.hp, 1, 50)) errors.push(`${where}.hp must be a whole 1 to 50`);
  if (!between(patch.othersHeal, 0, 50)) errors.push(`${where}.othersHeal must be a whole 0 to 50`);
  if (!between(patch.bodyWorth, 0, 50)) errors.push(`${where}.bodyWorth must be a whole 0 to 50`);
  for (const key of PATCH_TEXT) if (typeof patch[key] !== "string" || !patch[key]) errors.push(`${where}.${key} is required`);
  return errors;
}

export function validateEncounterV3(encounter, context = {}) {
  if (!encounter || typeof encounter !== "object") return ["encounter: not an object"];
  const errors = unknownKeys(encounter, ENCOUNTER_KEYS, `encounter ${encounter.id ?? "?"}`);
  for (const key of ["id", "profile", "stage"]) if (typeof encounter[key] !== "string" || !encounter[key]) errors.push(`encounter: ${key} is required`);
  if (!between(encounter.hp, 10, 300)) errors.push(`encounter ${encounter.id}: hp must be 10 to 300`);
  if (encounter.coopHp !== undefined && !between(encounter.coopHp, 10, 400)) errors.push(`encounter ${encounter.id}: coopHp must be 10 to 400`);
  if (!between(encounter.composure, 1, 5)) errors.push(`encounter ${encounter.id}: composure must be 1 to 5`);
  if (encounter.stageHeal !== undefined && !between(encounter.stageHeal, 1, 50)) errors.push(`encounter ${encounter.id}: stageHeal must be a whole 1 to 50`);
  if (encounter.stagePatch !== undefined) errors.push(...stagePatchErrors(encounter.stagePatch, `encounter ${encounter.id}: stagePatch`));
  if (!Array.isArray(encounter.arsenal) || !encounter.arsenal.length || !encounter.arsenal.every((id) => typeof id === "string" && id)) errors.push(`encounter ${encounter.id}: arsenal must list catalog IDs`);
  if (!Array.isArray(encounter.phases) || !encounter.phases.length) return [...errors, "encounter: phases are required"];
  const named = { parts: new Set(), deadlines: new Set() };
  encounter.phases.forEach((phase, index) => errors.push(...phaseErrors(phase, index, encounter, named, context)));
  return errors;
}

const turnSteps = (encounter) => encounter.phases.flatMap((phase) => phase.turns.flat());

/** Why an encounter's Arsenal cannot be dealt from `byId` (the dealt cards): unknown cards, wrong kinds, steps naming a
 * card the Arsenal lacks, a Guard with no Boss Defense to place. */
export function arsenalErrors(encounter, byId) {
  const cards = encounter.arsenal.map((id) => byId.get(id));
  const errors = encounter.arsenal.filter((id, at) => !cards[at]).map((id) => `${encounter.id}: arsenal card ${id} is not dealt`);
  const kinds = new Set(cards.filter(Boolean).map((card) => card.subtype));
  for (const card of cards.filter(Boolean)) if (!["Boss Attack", "Boss Defense"].includes(card.subtype)) errors.push(`${encounter.id}: ${card.catalogId} is a ${card.subtype}, not a Boss Attack or Boss Defense`);
  if (!kinds.has("Boss Attack")) errors.push(`${encounter.id}: the arsenal needs at least one Boss Attack`);
  const steps = turnSteps(encounter);
  if (steps.some((step) => step.verb === "guardUp") && !kinds.has("Boss Defense")) errors.push(`${encounter.id}: a guardUp step needs a Boss Defense in the arsenal`);
  for (const step of steps.filter((entry) => entry.card)) if (!encounter.arsenal.includes(step.card)) errors.push(`${encounter.id}: step card ${step.card} is not in the arsenal`);
  return errors;
}

/** The settings a revision 3 fight may be played at (docs/bosses-v3.md §4.7). */
export const BOSS_TIERS = Object.freeze(["standard", "master"]);
// A V3 Boss is scripted, so Boss Blitz difficulty never reached it; Master is one generic change that adds no rule
// to learn (docs/bosses-v3.md §4.7, owner decision 442).
const MASTER = { composure: 1, hpScale: 1.25 };

/** The encounter at a setting: Master adds one Composure (5 at most) and a quarter more HP; Standard is unchanged. */
export function encounterAtTier(encounter, tier = "standard") {
  if (!BOSS_TIERS.includes(tier)) throw new Error(`Boss tier ${tier} is not one of ${BOSS_TIERS.join(", ")}`);
  if (tier === "standard") return encounter;
  const scaled = (hp) => (hp === undefined ? undefined : Math.round(hp * MASTER.hpScale));
  return { ...encounter, composure: Math.min(5, encounter.composure + MASTER.composure), hp: scaled(encounter.hp), ...(encounter.coopHp === undefined ? {} : { coopHp: scaled(encounter.coopHp) }) };
}

/** Does a phase's trigger hold? A single trigger as revision 2's, or `anyOf` when any of its triggers holds. */
export function triggerHolds(trigger, facts) {
  return trigger?.anyOf ? trigger.anyOf.some((alternative) => singleTriggerHolds(alternative, facts)) : singleTriggerHolds(trigger, facts);
}

/** The phase to be in now: the deepest later phase whose trigger holds, never earlier than `current`. */
export function phaseIndexFor(encounter, facts, current = 0) {
  let index = current;
  for (let next = current + 1; next < encounter.phases.length; next += 1) if (triggerHolds(encounter.phases[next].trigger, facts)) index = next;
  return index;
}

/** The encounter's HP for a table: solo `hp`, co-op `coopHp` (or hp × 1.4). */
export const encounterHp = (encounter, coop) => (coop ? encounter.coopHp ?? Math.round(encounter.hp * COOP_HP_RATIO) : encounter.hp);
