// Isolated Paper-Fu combat-v3 durability. The host owns qualification, effects,
// authoritative instance storage, UI visibility, and removal of broken passives.
// Always resolve the ENTIRE action before calling settleDurabilityUse.

const MAX_CONDITION = 100;
const QUALITY_WEAR = /* @__PURE__ */ Object.freeze({ Flimsy: 20, OfficeGrade: 10, Reinforced: 5, Industrial: 2 });
const QUANTILES = /* @__PURE__ */ Object.freeze({ p10: 0.1, p25: 0.25, p50: 0.5, p75: 0.75, p90: 0.9, p95: 0.95, p99: 0.99 });

export const DURABILITY_RULES = /* @__PURE__ */ Object.freeze({
  schemaVersion: 1,
  maxCondition: MAX_CONDITION,
  initialCondition: MAX_CONDITION,
  conditionVisibility: "hidden; host/debug/save data only",
  qualityWear: QUALITY_WEAR,
  scrapZone: "Scrap",
  equippedZone: "Equipped",
  timing: "Resolve the full qualifying action, subtract wear (floor 0), roll integer d100, then settle break.",
  breakRule: "roll > remaining condition; condition 0 always breaks; even forced breaks consume one roll",
});

export const DURABILITY_API = /* @__PURE__ */ Object.freeze({
  version: 1,
  module: "engine/durability.mjs",
  exports: Object.freeze({
    DURABILITY_RULES: "Frozen initial condition, quality wear, zones and timing contract.",
    DURABILITY_API: "Export signatures and parent integration responsibilities.",
    createDurabilityState: "({ instanceId, quality, zone = 'Inventory' }) -> immutable per-instance state at 100.",
    getDurabilityReceipt: "(state, actionId) -> prior immutable transition or null.",
    hasDurabilityAction: "(state, actionId) -> boolean; deduplicates by instance + action ID, never catalog ID.",
    settleDurabilityUse: "(state, { actionId, qualifies, effectResolved }, rollD100) -> { state, applied, reason, transition }.",
    moveDurabilityItem: "(state, zone) -> state; preserves condition and receipts; Scrap is terminal and break-only.",
    equipDurabilityItem: "(state) -> state in Equipped; preserves condition, receipts and existing readiness.",
    setDurabilityReady: "(state, ready) -> state; requires unbroken Equipped item; never repairs or wears.",
    repairDurabilityItem: "(state, { amount, explicit }) -> state; explicit=true, unbroken only, cap 100.",
    serializeDurabilityState: "(state) -> JSON string including all action receipts.",
    restoreDurabilityState: "(JSON string or parsed state) -> validated immutable state, no reset.",
    createDurabilityRng: "(uint32 seed or snapshot) -> { rollD100(), snapshot() }; serializable mulberry32-v1 stream.",
    analyzeDurability: "(quality) -> exact un-repaired item lifetime probabilities, mean, variance and quantiles.",
    simulateDurability: "(quality, { trials = 100000, seed = 20261202 }) -> seeded isolated lifetimes via the actual transition API.",
    buildDurabilityAnalysis: "({ trials = 100000, seed = 20261202 } = {}) -> complete deterministic analysis artifact.",
  }),
  integrationOrder: Object.freeze([
    "Create once per physical instance using its stable instanceId; never reinitialize on equip, ready or zone moves.",
    "Host decides qualifying use: participating weapon (Hit/Block/miss), positive applicable defense, or resolved printed activation. No wear for idle gear, fully bypassed defense, status DOT, or external exhaustion alone.",
    "Use one stable actionId for all strikes/hooks of an action; distinct activations/actions use distinct IDs. IDs must remain unique for the instance lifetime, including after load.",
    "Check hasDurabilityAction if a host callback can repeat the effect itself; settlement deduplicates wear and rolls, not host effects.",
    "Resolve every strike, rider and final-use effect before settlement; keep full item efficacy throughout that action. Host controls nested-action eligibility.",
    "Pass qualifies=true and effectResolved=true, with an injected function returning an integer 1..100. A no-qualification event records nothing and consumes no roll.",
    "Persist the returned state in authoritative instance storage immediately. Serialize all receipts and the host RNG state together; never retry against a stale pre-settlement snapshot.",
    "Only applied=true with transition.broke=true emits a break. Move the physical instance to its owner's separate Scrap zone, remove ongoing item passives and release attachments. Already resolved finite effects retain their duration.",
    "Keep condition off ordinary card/UI presentation. Ready/zone/equip operations do not repair. Repair requires a separate explicit effect; broken Scrap is never repairable, retrievable as discard, or equippable.",
  ]),
  scope: "Pure synchronous per-instance transitions; no app integration, card classification, UI RNG, match simulation or balance approval.",
});

function textId(value, name) {
  if (typeof value !== "string" || value.trim().length === 0) throw new TypeError(`${name} must be a nonempty string`);
  return value;
}

function integer(value, name, min, max = Number.MAX_SAFE_INTEGER) {
  if (!Number.isSafeInteger(value) || value < min || value > max) throw new RangeError(`${name} must be an integer in ${min}..${max}`);
  return value;
}

function wearFor(quality) {
  if (typeof quality !== "string" || !Object.hasOwn(QUALITY_WEAR, quality)) throw new RangeError(`Unknown durability quality: ${String(quality)}`);
  return QUALITY_WEAR[quality];
}

// Case-folds the two reserved zones so a host cannot slip past Scrap's terminal, break-only rule by writing "scrap".
function zoneName(zone) {
  textId(zone, "zone");
  const name = zone.trim();
  if (name.toLowerCase() === "scrap") return "Scrap";
  if (name.toLowerCase() === "equipped") return "Equipped";
  return name;
}

function freezeState(state) {
  for (const receipt of state.receipts) Object.freeze(receipt);
  Object.freeze(state.receipts);
  return Object.freeze(state);
}

function assertState(state) {
  if (!state || state.schemaVersion !== 1) throw new TypeError("Unsupported durability state schema");
  textId(state.instanceId, "instanceId");
  wearFor(state.quality);
  integer(state.condition, "condition", 0, MAX_CONDITION);
  if (typeof state.broken !== "boolean" || typeof state.ready !== "boolean") throw new TypeError("broken and ready must be booleans");
  if (zoneName(state.zone) !== state.zone) throw new TypeError("State zone must be canonical");
  if (state.broken !== (state.zone === "Scrap")) throw new TypeError("Only broken items belong in Scrap; Scrap is terminal");
  if (!state.broken && state.condition === 0) throw new TypeError("Zero condition must be broken");
  if (state.ready && state.zone !== "Equipped") throw new TypeError("Only Equipped items can be ready");
  if (!Array.isArray(state.receipts)) throw new TypeError("Durability action receipts must be an array");
  const seen = new Set();
  let previous = null;
  for (const receipt of state.receipts) {
    textId(receipt.actionId, "receipt.actionId");
    if (seen.has(receipt.actionId)) throw new TypeError("Duplicate durability action receipt");
    seen.add(receipt.actionId);
    // Condition 0 always breaks, so no recorded use can start from it.
    integer(receipt.conditionBefore, "receipt.conditionBefore", 1, MAX_CONDITION);
    integer(receipt.roll, "receipt.roll", 1, 100);
    if (receipt.instanceId !== state.instanceId || receipt.quality !== state.quality || receipt.wear !== wearFor(state.quality)
      || receipt.conditionAfter !== Math.max(0, receipt.conditionBefore - receipt.wear)
      || receipt.broke !== (receipt.conditionAfter === 0 || receipt.roll > receipt.conditionAfter)
      || receipt.forced !== (receipt.conditionAfter === 0)) throw new TypeError("Invalid durability action receipt");
    // Condition only falls between receipts unless an explicit repair raised it, and nothing follows a break.
    if (previous?.broke || receipt.conditionBefore < (previous?.conditionAfter ?? MAX_CONDITION)) throw new TypeError("Invalid durability action history");
    previous = receipt;
  }
  // Repairs can leave condition above the last receipt, but a broken item is never repaired, so its condition is exact.
  if (state.broken !== (previous?.broke ?? false)
    || state.condition < (previous?.conditionAfter ?? MAX_CONDITION)
    || (state.broken && state.condition !== previous.conditionAfter)) throw new TypeError("Durability state contradicts action history");
  return state;
}

export function createDurabilityState({ instanceId, quality, zone = "Inventory" }) {
  textId(instanceId, "instanceId");
  wearFor(quality);
  const destination = zoneName(zone);
  if (destination === "Scrap") throw new TypeError("New items cannot start in Scrap");
  return freezeState({ schemaVersion: 1, instanceId, quality, condition: MAX_CONDITION, broken: false, zone: destination, ready: false, receipts: [] });
}

export function getDurabilityReceipt(state, actionId) {
  assertState(state);
  textId(actionId, "actionId");
  return state.receipts.find((receipt) => receipt.actionId === actionId) ?? null;
}

export function hasDurabilityAction(state, actionId) {
  return getDurabilityReceipt(state, actionId) !== null;
}

/** Call once the action has finished. Duplicate returns retain the CURRENT state,
 * including any intervening repair/move, and never consume another RNG draw. */
export function settleDurabilityUse(state, { actionId, qualifies, effectResolved }, rollD100) {
  const previous = getDurabilityReceipt(state, actionId);
  if (previous) return { state, applied: false, reason: "duplicate", transition: previous };
  if (typeof qualifies !== "boolean") throw new TypeError("qualifies must be explicit true or false");
  if (!qualifies) return { state, applied: false, reason: "not-qualifying", transition: null };
  if (state.broken) throw new TypeError("Broken Scrap cannot be used");
  // "Final use fully resolves" (combat-v3 authoring contract): the item keeps full efficacy through the action that
  // breaks it.
  if (effectResolved !== true) throw new TypeError("Resolve the entire effect before durability settlement");
  if (typeof rollD100 !== "function") throw new TypeError("Inject a rollD100 function returning an integer 1..100");
  const wear = wearFor(state.quality);
  const conditionAfter = Math.max(0, state.condition - wear);
  // Exactly one injected d100 call, including when conditionAfter is zero.
  const roll = integer(rollD100(), "d100 roll", 1, 100);
  const broke = conditionAfter === 0 || roll > conditionAfter;
  const transition = Object.freeze({ instanceId: state.instanceId, actionId, quality: state.quality, wear, conditionBefore: state.condition, conditionAfter, roll, forced: conditionAfter === 0, broke });
  const next = freezeState({ ...state, condition: conditionAfter, broken: broke, zone: broke ? "Scrap" : state.zone, ready: broke ? false : state.ready, receipts: [...state.receipts, transition] });
  return { state: next, applied: true, reason: "settled", transition };
}

export function moveDurabilityItem(state, zone) {
  assertState(state);
  const destination = zoneName(zone);
  if (state.broken && destination !== "Scrap") throw new TypeError("Scrap cannot leave its separate terminal zone");
  if (!state.broken && destination === "Scrap") throw new TypeError("Only a durability break can move an item to Scrap");
  if (state.zone === destination) return state;
  // Only Equipped items can be ready, so any zone change drops readiness; condition and receipts never reset on a move.
  return freezeState({ ...state, zone: destination, ready: false });
}

export function equipDurabilityItem(state) {
  return moveDurabilityItem(state, "Equipped");
}

export function setDurabilityReady(state, ready) {
  assertState(state);
  if (state.broken || state.zone !== "Equipped") throw new TypeError("Ready/exhaust requires unbroken Equipped equipment");
  if (typeof ready !== "boolean") throw new TypeError("ready must be a boolean");
  return freezeState({ ...state, ready });
}

export function repairDurabilityItem(state, { amount, explicit }) {
  assertState(state);
  if (state.broken) throw new TypeError("Broken Scrap cannot be repaired");
  if (explicit !== true) throw new TypeError("Repair requires an explicit repair effect");
  integer(amount, "repair amount", 1);
  return freezeState({ ...state, condition: Math.min(MAX_CONDITION, state.condition + Math.min(amount, MAX_CONDITION)) });
}

export function serializeDurabilityState(state) {
  assertState(state);
  return JSON.stringify(state);
}

export function restoreDurabilityState(saved) {
  // Rebuilt from the known fields so stray save-data keys never ride along, and receipts are copied so freezing them
  // leaves the caller's parsed object untouched.
  const state = assertState(typeof saved === "string" ? JSON.parse(saved) : saved);
  return freezeState({ schemaVersion: 1, instanceId: state.instanceId, quality: state.quality, condition: state.condition, broken: state.broken, zone: state.zone, ready: state.ready, receipts: state.receipts.map((receipt) => ({ ...receipt })) });
}

/** Mulberry32 with rejection sampling for integer 1..100. Snapshot the stream
 * beside item state for exact save/reload replay; never uses Math.random. */
export function createDurabilityRng(seedOrSnapshot) {
  const restored = typeof seedOrSnapshot === "object" && seedOrSnapshot !== null;
  if (restored && seedOrSnapshot.algorithm !== "mulberry32-v1") throw new TypeError("Unsupported durability RNG snapshot");
  let state = integer(restored ? seedOrSnapshot.state : seedOrSnapshot, "RNG state/seed", 0, 0xffffffff);
  let draws = restored ? integer(seedOrSnapshot.draws, "RNG draws", 0) : 0;
  let uint32Draws = restored ? integer(seedOrSnapshot.uint32Draws, "RNG uint32Draws", draws) : 0;
  return Object.freeze({
    rollD100() {
      let value;
      do {
        state = (state + 0x6d2b79f5) >>> 0;
        let mixed = state;
        mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
        mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
        value = (mixed ^ (mixed >>> 14)) >>> 0;
        uint32Draws += 1;
        // 4294967200 is the largest multiple of 100 below 2^32: rejecting the rest keeps value % 100 unbiased.
      } while (value >= 4294967200);
      draws += 1;
      return (value % 100) + 1;
    },
    snapshot() { return { algorithm: "mulberry32-v1", state, draws, uint32Draws }; },
  });
}

function lifetimeQuantiles(distribution) {
  // 1 - 0.9 rounds just below 0.1 in IEEE doubles. Treat machine-precision
  // equality as equality so OfficeGrade's p10 remains its first use.
  return Object.fromEntries(Object.entries(QUANTILES).map(([name, probability]) => [name, distribution.find((row) => row.cumulativeBreakProbability + Number.EPSILON >= probability).use]));
}

export function analyzeDurability(quality) {
  const wear = wearFor(quality);
  const maxUses = Math.ceil(MAX_CONDITION / wear);
  let survival = 1;
  const distribution = [];
  for (let use = 1; use <= maxUses; use += 1) {
    const conditionAfterWear = Math.max(0, MAX_CONDITION - use * wear);
    const reachesUseProbability = survival;
    survival *= conditionAfterWear / 100;
    distribution.push({ use, conditionAfterWear, conditionalBreakProbability: 1 - conditionAfterWear / 100, reachesUseProbability, survivesUseProbability: survival, breaksOnUseProbability: reachesUseProbability - survival, cumulativeBreakProbability: 1 - survival });
  }
  const meanUses = distribution.reduce((sum, row) => sum + row.reachesUseProbability, 0);
  const secondMoment = distribution.reduce((sum, row) => sum + (2 * row.use - 1) * row.reachesUseProbability, 0);
  // Floating-point cancellation in E[T^2] - E[T]^2 can dip just below 0, so the variance is clamped there.
  return { quality, wear, maxUses, meanUses, variance: Math.max(0, secondMoment - meanUses ** 2), quantiles: lifetimeQuantiles(distribution), distribution };
}

export function simulateDurability(quality, { trials = 100000, seed = 20261202 } = {}) {
  const exact = analyzeDurability(quality);
  integer(trials, "trials", 1);
  const rng = createDurabilityRng(seed);
  const histogram = Array(exact.maxUses).fill(0);
  for (let trial = 0; trial < trials; trial += 1) {
    let state = createDurabilityState({ instanceId: `simulation-${trial}`, quality });
    let uses = 0;
    while (!state.broken) {
      uses += 1;
      state = settleDurabilityUse(state, { actionId: `use-${uses}`, qualifies: true, effectResolved: true }, rng.rollD100).state;
    }
    histogram[uses - 1] += 1;
  }
  const totalUses = histogram.reduce((sum, count, index) => sum + (index + 1) * count, 0);
  const meanUses = totalUses / trials;
  const sampleVariance = trials === 1 ? 0 : histogram.reduce((sum, count, index) => sum + count * ((index + 1) - meanUses) ** 2, 0) / (trials - 1);
  const standardError = Math.sqrt(sampleVariance / trials);
  let broken = 0;
  const distribution = histogram.map((breakCount, index) => {
    broken += breakCount;
    return { use: index + 1, breakCount, breaksOnUseProbability: breakCount / trials, cumulativeBreakProbability: broken / trials, survivesUseProbability: (trials - broken) / trials };
  });
  return { trials, seed, algorithm: "mulberry32-v1; uint32 rejection sampling then modulo 100 + 1", totalUses, rngFinalSnapshot: rng.snapshot(), meanUses, sampleVariance, standardError, approximate95PercentMeanInterval: [meanUses - 1.96 * standardError, meanUses + 1.96 * standardError], meanErrorVsExact: meanUses - exact.meanUses, maxAbsoluteSurvivalError: Math.max(...distribution.map((row, index) => Math.abs(row.survivesUseProbability - exact.distribution[index].survivesUseProbability))), quantiles: lifetimeQuantiles(distribution), distribution };
}

// Its output is the checked-in tests/fixtures/second-printing-durability-analysis.json, which the tests compare with
// fresh results, so it carries no timestamp or ambient randomness.
export function buildDurabilityAnalysis({ trials = 100000, seed = 20261202 } = {}) {
  return {
    schemaVersion: 1,
    model: "Paper-Fu combat-v3 hidden per-instance condition",
    rules: DURABILITY_RULES,
    exportedApi: DURABILITY_API,
    scope: {
      experiment: "Independent item lifetimes with repeated qualifying uses, starting at 100; no repairs or other condition modifiers.",
      finalUseIncluded: true,
      fullMatchSimulation: false,
      balanceClaim: false,
      limitations: ["Qualifying-use cadence, card value/cost, match length, statuses, fighter abilities, replacement availability and repair access are not modeled.", "These lifetime estimates do not establish full-match balance, deck strength, quality assignments, or integration readiness.", "Hidden condition preserves full effect until break. Quantiles count the final resolved use, not rounds or turns.", "Each quality uses a separate RNG initialized to the same recorded seed; samples across qualities are not asserted independent.", "Monte Carlo is a deterministic seeded diagnostic; approximate confidence intervals do not constitute balance approval."],
    },
    methodology: {
      survival: "S(0)=1; c(k)=max(0,100-k*wear); S(k)=product(j=1..k,c(j)/100)=P(T>k).",
      lifetime: "P(T=k)=S(k-1)-S(k); every reaching action resolves, including the break action.",
      mean: "E[T]=sum(k=0..ceil(100/wear)-1,S(k)).",
      variance: "E[T^2]=sum(k=1..ceil(100/wear),(2*k-1)*S(k-1)); Var[T]=E[T^2]-E[T]^2.",
      quantiles: "Smallest integer k with P(T<=k)>=p; p10/p25/p50/p75/p90/p95/p99.",
      monteCarlo: "100000 item lifetimes per quality by default, using createDurabilityState and settleDurabilityUse. One d100 draw per resolved use, including forced zero-condition breaks.",
      reproduction: "Import buildDurabilityAnalysis from engine/durability.mjs; JSON.stringify(buildDurabilityAnalysis({trials:100000,seed:20261202}),null,2) + '\\n'. No timestamp or ambient randomness.",
      trialsPerQuality: trials,
      seedPerQuality: seed,
    },
    qualities: Object.fromEntries(Object.keys(QUALITY_WEAR).map((quality) => [quality, { analytic: analyzeDurability(quality), monteCarlo: simulateDurability(quality, { trials, seed }) }])),
  };
}
