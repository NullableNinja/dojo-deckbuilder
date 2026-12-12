/**
 * Boss encounters (UNI-10, owner decision 159): an opt-in, data-driven contract that turns a Boss Blitz stage into a
 * personal encounter without new engine code per Boss. Nothing here names a card or a Boss: an encounter is plain
 * data, validated strictly, and read by BossBlitzGame through a few hooks. A stage without an encounter plays exactly
 * as before (the shared 32-card Arsenal, the stage's numbers), so existing saves and replays are unchanged.
 *
 * An encounter:
 *   { id, title,
 *     arsenal?: { universal: [ids], campaign: [ids], personal: [ids], legendary: [ids] }   // Boss Arsenal cards
 *     phases: [{ id, name, transition?, at?: { hpAtMost?: number, hpFractionAtMost?: number },
 *                attackBonus?, defenseBonus?, speedBonus?, attacksPerTurn?, coopAttacksPerTurn?,
 *                arsenalAdd?: [ids], intents: [intent, ...] }] }
 * An intent (telegraphed one Boss Turn ahead; the phase's intents repeat in order):
 *   { id, name, telegraph, zone?: "High"|"Mid"|"Low", power?: number, target?: "lowestHp"|"highestHp",
 *     counter?: { selfDamage?: number, exposeDefense?: number } }   // what happens when the telegraphed Attack is blocked
 *
 * Phases are entered in order when the Boss's HP falls to their threshold (checked after every Attack), never skipped
 * backwards; entering one applies its stat changes, shuffles its `arsenalAdd` cards into the Boss's deck and
 * telegraphs afresh. A telegraph sets the actual next Boss Attack aside (the first Boss Attack card in the deck that
 * fits the intent's zone), so what players are shown is exactly what comes. Randomness only from the game's RNG.
 */

const ZONES = new Set(["High", "Mid", "Low"]);
const TARGETS = new Set(["lowestHp", "highestHp"]);
const FAMILIES = ["universal", "campaign", "personal", "legendary"];
const ENCOUNTER_KEYS = new Set(["id", "title", "arsenal", "phases"]);
const PHASE_KEYS = new Set(["id", "name", "transition", "at", "attackBonus", "defenseBonus", "speedBonus", "attacksPerTurn", "coopAttacksPerTurn", "arsenalAdd", "intents"]);
const INTENT_KEYS = new Set(["id", "name", "telegraph", "zone", "power", "target", "counter"]);
const COUNTER_KEYS = new Set(["selfDamage", "exposeDefense"]);
const ARSENAL_SUBTYPES = new Set(["Boss Attack", "Boss Defense", "Boss Technique"]);

const isInt = (value) => Number.isInteger(value);
const unknownKeys = (object, allowed, label) => Object.keys(object ?? {}).filter((key) => !allowed.has(key)).map((key) => `${label}: unknown field "${key}"`);

/** Every reason an encounter cannot run (empty when it can). `byId` resolves catalog IDs to cards. */
export function validateEncounter(encounter, byId) {
  const errors = [];
  if (!encounter || typeof encounter !== "object") return ["encounter: not an object"];
  errors.push(...unknownKeys(encounter, ENCOUNTER_KEYS, "encounter"));
  if (typeof encounter.id !== "string" || !encounter.id) errors.push("encounter: id is required");
  const arsenalCard = (id, label) => { const card = byId.get(id); if (!card || !ARSENAL_SUBTYPES.has(card.subtype)) errors.push(`${label}: ${id} is not a Boss Arsenal card`); return card; };
  if (encounter.arsenal !== undefined) {
    errors.push(...unknownKeys(encounter.arsenal, new Set(FAMILIES), "arsenal"));
    const cards = FAMILIES.flatMap((family) => (encounter.arsenal[family] ?? []).map((id) => arsenalCard(id, `arsenal.${family}`)));
    if (!cards.some((card) => card?.subtype === "Boss Attack")) errors.push("arsenal: needs at least one Boss Attack");
  }
  if (!Array.isArray(encounter.phases) || !encounter.phases.length) return [...errors, "encounter: phases are required"];
  let lastThreshold = Infinity;
  encounter.phases.forEach((phase, index) => {
    const label = `phase ${phase?.id ?? index}`;
    errors.push(...unknownKeys(phase, PHASE_KEYS, label));
    if (typeof phase.id !== "string" || typeof phase.name !== "string") errors.push(`${label}: id and name are required`);
    if (index === 0 && phase.at) errors.push(`${label}: the first phase starts the stage and takes no "at"`);
    if (index > 0) {
      const at = phase.at ?? {};
      errors.push(...unknownKeys(at, new Set(["hpAtMost", "hpFractionAtMost"]), `${label}.at`));
      const threshold = isInt(at.hpAtMost) && at.hpAtMost > 0 ? at.hpAtMost : typeof at.hpFractionAtMost === "number" && at.hpFractionAtMost > 0 && at.hpFractionAtMost < 1 ? at.hpFractionAtMost : null;
      if (threshold === null || (at.hpAtMost !== undefined && at.hpFractionAtMost !== undefined)) errors.push(`${label}: "at" needs exactly one of hpAtMost (whole HP) or hpFractionAtMost (0–1)`);
      else if (at.hpFractionAtMost !== undefined) { if (at.hpFractionAtMost >= lastThreshold) errors.push(`${label}: thresholds must fall phase by phase`); lastThreshold = at.hpFractionAtMost; }
    }
    for (const key of ["attackBonus", "defenseBonus", "speedBonus"]) if (phase[key] !== undefined && !isInt(phase[key])) errors.push(`${label}: ${key} must be a whole number`);
    for (const key of ["attacksPerTurn", "coopAttacksPerTurn"]) if (phase[key] !== undefined && !(isInt(phase[key]) && phase[key] >= 1 && phase[key] <= 3)) errors.push(`${label}: ${key} must be 1 to 3`);
    for (const id of phase.arsenalAdd ?? []) arsenalCard(id, `${label}.arsenalAdd`);
    if (!Array.isArray(phase.intents) || !phase.intents.length) { errors.push(`${label}: at least one intent is required`); return; }
    for (const intent of phase.intents) {
      const where = `${label} intent ${intent?.id ?? "?"}`;
      errors.push(...unknownKeys(intent, INTENT_KEYS, where));
      if (typeof intent.id !== "string" || typeof intent.name !== "string" || typeof intent.telegraph !== "string") errors.push(`${where}: id, name and telegraph are required`);
      if (intent.zone !== undefined && !ZONES.has(intent.zone)) errors.push(`${where}: zone must be High, Mid or Low`);
      if (intent.power !== undefined && !(isInt(intent.power) && intent.power >= 0 && intent.power <= 5)) errors.push(`${where}: power must be 0 to 5`);
      if (intent.target !== undefined && !TARGETS.has(intent.target)) errors.push(`${where}: target must be lowestHp or highestHp`);
      errors.push(...unknownKeys(intent.counter, COUNTER_KEYS, `${where}.counter`));
      for (const key of COUNTER_KEYS) if (intent.counter?.[key] !== undefined && !(isInt(intent.counter[key]) && intent.counter[key] >= 1 && intent.counter[key] <= 10)) errors.push(`${where}: counter.${key} must be 1 to 10`);
    }
  });
  return errors;
}

/** The Boss's deck for an encounter: its Arsenal families when it names them, else the shared Arsenal. */
export function encounterArsenal(encounter, byId, sharedArsenal) {
  if (!encounter.arsenal) return sharedArsenal;
  return FAMILIES.flatMap((family) => (encounter.arsenal[family] ?? []).map((id) => byId.get(id)));
}

/** The HP at or below which a phase begins, for a Boss with `maxHp`. */
function phaseThreshold(phase, maxHp) {
  if (!phase.at) return Infinity;
  return phase.at.hpAtMost ?? Math.floor(maxHp * phase.at.hpFractionAtMost);
}

/** The phase a Boss at `hp` should be in: the deepest whose threshold it has reached, never earlier than `current`. */
export function phaseFor(encounter, hp, maxHp, current = 0) {
  let index = current;
  for (let next = current + 1; next < encounter.phases.length; next += 1) if (hp <= phaseThreshold(encounter.phases[next], maxHp)) index = next;
  return index;
}

/** The intent telegraphed for the Boss's `count`-th turn in a phase (they repeat in order). */
export const intentAt = (phase, count) => phase.intents[count % phase.intents.length];
