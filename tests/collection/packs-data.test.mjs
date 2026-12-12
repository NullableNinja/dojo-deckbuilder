// content/packs.json (collection / booster / Clearance Level proposal) stays valid against the catalog: the collectible
// cards and booster series of the Second Printing, the shared fighters and the Second Printing's Boss Profiles.
import assert from "node:assert/strict";
import test from "node:test";
import { checkPacks, loadPackInputs, validateSchema } from "../../scripts/check/check-packs.mjs";
import { economyCards } from "../../engine/economy/collection.mjs";

const canonical = loadPackInputs();
const fresh = () => structuredClone(canonical);
const errorsOf = (inputs) => checkPacks(inputs).errors;
const assertFlags = (inputs, pattern) => {
  const errors = errorsOf(inputs);
  assert.ok(errors.some((error) => pattern.test(error)), `expected an error matching ${pattern}, got:\n${errors.join("\n") || "(none)"}`);
};
const pack = (inputs, id) => inputs.packs.packs.find((candidate) => candidate.id === id);
const firstBooster = (inputs) => inputs.series[0];
/** The cards the economy names: fighters, Boss Profiles and the collectible cards. */
const catalogOf = (inputs) => economyCards(inputs.packs, inputs);

test("the canonical packs proposal passes every check", () => {
  assert.deepEqual(errorsOf(fresh()), []);
});

test("every collectible card is assigned to exactly one pack or series", () => {
  const inputs = fresh();
  const { packs, series } = inputs;
  const collectible = catalogOf(inputs).filter((card) => packs.collection.collectibleDecks.includes(card.deck)).map((card) => card.catalogId).sort();
  const assigned = [...packs.packs, ...series].flatMap((candidate) => candidate.cards.map((entry) => entry.catalogId)).sort();
  assert.deepEqual(assigned, collectible);
  assert.equal(packs.status, "approved");
});

test("a card assigned twice is reported", () => {
  const inputs = fresh();
  firstBooster(inputs).cards.push({ ...pack(inputs, "orientation").cards[0] });
  assertFlags(inputs, /assigned more than once/);
});

test("an unassigned collectible card is reported", () => {
  const inputs = fresh();
  firstBooster(inputs).cards.pop();
  assertFlags(inputs, /is collectible but in no pack or series/);
});

test("unknown keys, renamed cards and non-collectible cards are reported", () => {
  const unknown = fresh();
  pack(unknown, "orientation").cards[0].catalogId = "SP:DDB-ATK-CORE-999";
  assertFlags(unknown, /SP:DDB-ATK-CORE-999 is not a collectible card/);

  const renamed = fresh();
  pack(renamed, "orientation").cards[0].name = "Not The Printed Name";
  assertFlags(renamed, /is named ".*", not "Not The Printed Name"/);

  const fighter = fresh();
  firstBooster(fighter).cards.push({ catalogId: "DDB-CHR-CORE-001", name: "Auntie Parry" });
  assertFlags(fighter, /which is not collectible/);

  const bareId = fresh();
  pack(bareId, "orientation").cards[0].catalogId = pack(bareId, "orientation").cards[0].catalogId.replace(/^SP:/, "");
  assertFlags(bareId, /must match/);
});

test("packs carry no rarity, and every booster holds at least one pack", () => {
  const rarity = fresh();
  pack(rarity, "orientation").cards[0].rarity = "common";
  assertFlags(rarity, /unexpected property "rarity"/);

  const tiny = fresh();
  firstBooster(tiny).cards.splice(4);
  assertFlags(tiny, /fewer than one pack of 5/);

  const booster = fresh();
  booster.packs.packs.push({ ...pack(booster, "orientation"), id: "extra", kind: "booster" });
  assertFlags(booster, /\.kind: must be one of starter/);
});

test("every Character and Boss Profile starts available or is unlocked exactly once", () => {
  const inputs = fresh();
  const { packs, series } = inputs;
  const cards = catalogOf(inputs);
  const rewards = [...packs.levelTrack.levels.flatMap((level) => level.rewards), ...series.flatMap((candidate) => candidate.completionRewards ?? [])];
  for (const [kind, rewardKind] of [["characters", "unlock-character"], ["bosses", "unlock-boss"]]) {
    const { deck, starting } = packs.unlockables[kind];
    // A fighter marked comingSoon reserves its ID before its card exists (the level-30 examiners): counted once it exists.
    const exists = new Set(cards.map((card) => card.catalogId));
    const available = [...starting.map((ref) => ref.catalogId), ...rewards.filter((reward) => reward.kind === rewardKind && (!reward.comingSoon || exists.has(reward.catalogId))).map((reward) => reward.catalogId)].sort();
    assert.deepEqual(available, cards.filter((card) => card.deck === deck).map((card) => card.catalogId).sort(), kind);
  }

  const forgotten = fresh();
  for (const level of forgotten.packs.levelTrack.levels) level.rewards = level.rewards.filter((reward) => reward.catalogId !== "DDB-CHR-CORE-024");
  assertFlags(forgotten, /DDB-CHR-CORE-024 \(Master Mimen\) is neither starting nor unlocked/);

  const twice = fresh();
  twice.packs.levelTrack.levels[1].rewards.push({ kind: "unlock-boss", catalogId: "DDB-BPR-CORE-002", name: "Captain Cone, Prophet of the Double-Parked Path" });
  assertFlags(twice, /DDB-BPR-CORE-002 is made available more than once/);

  const wrongDeck = fresh();
  wrongDeck.packs.levelTrack.levels[1].rewards.push({ kind: "unlock-character", catalogId: "DDB-BPR-CORE-001", name: "Archive of Practical Fighting Wisdom, Now Upright" });
  assertFlags(wrongDeck, /is in Boss Profile Deck, not Character Deck/);
});

test("the starting roster covers every mode", () => {
  const fewFighters = fresh();
  fewFighters.packs.unlockables.characters.starting.splice(2);
  assertFlags(fewFighters, /only 2 starting Characters; the largest roster needs 3/);

  const noFinalBoss = fresh();
  const byId = new Map(catalogOf(noFinalBoss).map((card) => [card.catalogId, card]));
  noFinalBoss.packs.unlockables.bosses.starting = noFinalBoss.packs.unlockables.bosses.starting.filter((ref) => !byId.get(ref.catalogId).tags.includes("Final Boss"));
  assertFlags(noFinalBoss, /cannot field a different starting Boss Profile for every stage/);
});

test("unlockEverything is the single switch that turns packs and unlocks off", () => {
  const open = fresh();
  open.packs.unlockEverything = true;
  firstBooster(open).cards.pop();
  for (const level of open.packs.levelTrack.levels) level.rewards = level.rewards.filter((reward) => reward.kind !== "unlock-character" && reward.kind !== "unlock-boss");
  for (const candidate of open.series) delete candidate.completionRewards;
  delete open.packs.secondPrinting.mirrorCompletionRewards;
  assert.deepEqual(errorsOf(open), []);
});

test("the starter pool must play a full game", () => {
  const noLowAttack = fresh();
  const orientation = pack(noLowAttack, "orientation");
  const byId = new Map(catalogOf(noLowAttack).map((card) => [card.catalogId, card]));
  const coversLow = (entry) => byId.get(entry.catalogId).designType === "Attack" && /Low|Any/.test(byId.get(entry.catalogId).zone);
  orientation.cards = orientation.cards.filter((entry) => !coversLow(entry));
  assertFlags(noLowAttack, /no Low Attack/);

  const fewArmor = fresh();
  pack(fewArmor, "orientation").cards = pack(fewArmor, "orientation").cards.filter((entry) => byId.get(entry.catalogId).designType !== "Armor");
  assertFlags(fewArmor, /has 0 Armor cards; needs at least/);
});

test("the level track and earn rules reference real modes, belts, currencies and boosters", () => {
  const merit = fresh();
  merit.packs.levelTrack.levels[3].meritTotal = merit.packs.levelTrack.levels[2].meritTotal;
  assertFlags(merit, /level 4 meritTotal must be greater/);

  const belt = fresh();
  belt.packs.levelTrack.diplomas[1].belt = "plaid";
  assertFlags(belt, /unknown belt "plaid"/);

  const mode = fresh();
  mode.packs.earnRules.modes[0].mode = "arm-wrestling";
  assertFlags(mode, /unknown mode "arm-wrestling"/);

  const currency = fresh();
  currency.packs.earnRules.matchResults.win = { doubloons: 1 };
  assertFlags(currency, /unknown currency "doubloons"/);

  // A series opens at its own unlockLevel; a track reward announces it at that level, at most once, and names a series.
  const wrongLevel = fresh();
  const announced = wrongLevel.packs.levelTrack.levels.find((level) => level.rewards.some((reward) => reward.kind === "unlock-booster"));
  const reward = announced.rewards.find((candidate) => candidate.kind === "unlock-booster");
  wrongLevel.packs.levelTrack.levels[announced.level].rewards.push({ ...reward });
  assertFlags(wrongLevel, new RegExp(`"${reward.pack}" opens at level ${announced.level} \\(its unlockLevel\\), not here`));
  assertFlags(wrongLevel, new RegExp(`booster "${reward.pack}" is opened 2 times`));

  const unknownSeries = fresh();
  unknownSeries.packs.levelTrack.levels[0].rewards.push({ kind: "unlock-booster", pack: "iron-wall" });
  assertFlags(unknownSeries, /"iron-wall" is not a booster/);
});

test("the schema rejects unknown properties and the checker rejects unknown schema keywords", () => {
  const extra = fresh();
  extra.packs.packs[0].setSymbol = "star";
  assertFlags(extra, /unexpected property "setSymbol"/);
  assert.match(validateSchema(1, { type: "integer", oneOf: [] }).join("\n"), /unsupported keyword "oneOf"/);
});
