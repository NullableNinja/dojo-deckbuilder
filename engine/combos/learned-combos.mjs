// How Second Printing players learn and use Learned Combos (owner decision 226 and the Combo offer fix;
// docs/combo-redesign-options.md, recommendation A + B). The amounts are data, content/editions/second-printing/
// learned-combos.json:
//
//   momentum      { cap, perHit, perBlock }  a meter filled by the player's own Hits and Blocks, never by Focus; a Combo
//                                            is used by paying its printed Momentum from it
//   known         { max }                    how many Combos a player knows at once
//   draft         { offers, forget }         at each Belt promotion: learn 1 of this many, free, on one sheet
//                                            ("same-sheet": what to forget is picked there too; "second-prompt": asked after)
//   breakthrough  { offer, perMatch, offersPerTurn, chance, standsForTurns }
//                                            perform the pattern of a Combo you do not know: it may be offered.
//                                            "quiet": a standing offer the player opens when they like, for standsForTurns
//                                            of their turns; "prompt": a choice at once. perMatch and offersPerTurn cap
//                                            the offers (left out: no cap); chance is rolled from the match seed.
//   repeatOffers  false                      a Combo offered to a player is never offered to them again that match
//   earlierTables { name: overrides }        the rules older tables were played with (table option learnedCombos)
//
// Pure and framework-free: no game state, no randomness of its own (the game passes its seeded RNG or seed). The game
// (engine/game.mjs) owns the meter, the known Combos and the offers.

const DRAFT_FORGET = ["same-sheet", "second-prompt"];
const BREAKTHROUGH_OFFER = ["quiet", "prompt"];

function checked(name) {
  const fail = (rule) => { throw new TypeError(`learned-combos.json: ${name} must be ${rule}`); };
  return {
    count(value, min = 0) { return Number.isInteger(value) && value >= min ? value : fail(`an integer of at least ${min}`); },
    optionalCount(value, min = 1) { return value === undefined || value === null ? null : this.count(value, min); },
    oneOf(value, choices, fallback) { const chosen = value ?? fallback; return choices.includes(chosen) ? chosen : fail(`one of ${choices.join(", ")}`); },
    probability(value) { const chance = value ?? 1; return typeof chance === "number" && chance > 0 && chance <= 1 ? chance : fail("a number above 0 and at most 1"); },
  };
}

function draftRules(raw) {
  if (!raw) return null;
  return Object.freeze({
    offers: checked("draft.offers").count(raw.offers, 1),
    forget: checked("draft.forget").oneOf(raw.forget, DRAFT_FORGET, "second-prompt"),
  });
}

function breakthroughRules(raw) {
  if (!raw) return null;
  const rules = {
    offer: checked("breakthrough.offer").oneOf(raw.offer, BREAKTHROUGH_OFFER, "prompt"),
    perMatch: checked("breakthrough.perMatch").optionalCount(raw.perMatch),
    offersPerTurn: checked("breakthrough.offersPerTurn").optionalCount(raw.offersPerTurn),
    chance: checked("breakthrough.chance").probability(raw.chance),
    standsForTurns: checked("breakthrough.standsForTurns").count(raw.standsForTurns ?? 1, 1),
  };
  return Object.freeze(rules);
}

/** The rules a pack carries, checked, or null when the pack has none (then nothing is drafted or discovered and the
 * meter only moves when something fills it directly). `table` names one of `earlierTables`, whose overrides replace
 * the current rules' sections (an older save rebuilds with the rules it was played with). */
export function comboLearningRules(raw, table = null) {
  if (!raw) return null;
  const earlier = table ? raw.earlierTables?.[table] : null;
  if (table && !earlier) throw new TypeError(`learned-combos.json: no earlier table rules named ${table}`);
  const source = { ...raw, ...earlier };
  const momentum = source.momentum ?? {};
  const count = (value, name, min = 0) => checked(name).count(value, min);
  return Object.freeze({
    momentum: Object.freeze({ cap: count(momentum.cap, "momentum.cap", 1), perHit: count(momentum.perHit, "momentum.perHit"), perBlock: count(momentum.perBlock, "momentum.perBlock") }),
    known: Object.freeze({ max: count(source.known?.max, "known.max", 1) }),
    draft: draftRules(source.draft),
    breakthrough: breakthroughRules(source.breakthrough),
    repeatOffers: source.repeatOffers !== false,
  });
}

/** A number in [0, 1) fixed by the match seed and `key`: the same match always rolls the same, and no other dice move. */
export function seededRoll(seed, key) {
  let hash = (Number(seed) >>> 0) ^ 0x811c9dc5;
  for (const character of String(key)) hash = Math.imul(hash ^ character.charCodeAt(0), 0x01000193) >>> 0;
  hash ^= hash >>> 15; hash = Math.imul(hash, 0x2c1b3c6d); hash ^= hash >>> 12; hash = Math.imul(hash, 0x297a2d39); hash ^= hash >>> 15;
  return (hash >>> 0) / 2 ** 32;
}

/**
 * The Momentum one resolved Attack gives each side: its attacker for a Hit (the defender lost HP), its defender for a
 * Block (no actual HP loss: Barrier, DEF and Armor absorption included, decision 226). An Attack a Combo played gives
 * neither fighter any (Combo policy: offensive provenance).
 */
export function strikeMomentum(rules, { damage, comboRoot }) {
  if (!rules || comboRoot) return { attacker: 0, defender: 0 };
  return damage > 0 ? { attacker: rules.momentum.perHit, defender: 0 } : { attacker: 0, defender: rules.momentum.perBlock };
}

/** The meter after a gain, never above the cap (no rules: no cap). */
export function addMomentum(rules, current, amount) {
  const cap = rules?.momentum.cap ?? Infinity;
  return Math.max(0, Math.min(cap, current + amount));
}

/** A Learned Combo's printed Momentum cost (its MOMENTUM rail). */
export const comboMomentumCost = (card) => Number(card?.stats?.Momentum ?? 0);

/** `count` Combos from the supply, drawn with the game's seeded RNG. */
export function draftOffers(supply, count, rng) {
  return rng.shuffle([...supply]).slice(0, count);
}

/** The Breakthrough patterns: each running Combo's canonical requirement list (app/data/combo-requirements.json), the
 * pattern its First Printing card prints ("Jump Attack → Kick in a different Zone"). A Combo with none is only drafted. */
export function breakthroughPatterns(comboRequirements, comboIds) {
  const patterns = {};
  for (const id of comboIds) {
    const entry = comboRequirements?.cards?.[id];
    if (entry?.requirements?.length) patterns[id] = { requirements: entry.requirements, displayText: entry.displayText ?? "" };
  }
  return patterns;
}
