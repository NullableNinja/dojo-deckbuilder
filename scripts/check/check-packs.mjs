#!/usr/bin/env node
// Validates content/packs.json: its schema shape, pack and series membership against the collectible cards
// (content/editions/second-printing/collectible.json, "SP:" keys; the series are content/editions/second-printing/
// series.json), starting and unlockable Characters (content/cards.json) and Boss Profiles (the Second Printing's,
// content/editions/second-printing/runtime.json), starter-pool health, earn rules and the Clearance Level track.
// No First Printing Technique or Item card is read. Run directly (`npm run packs:check`) or import checkPacks() in tests.
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { economyCards } from "../../engine/economy/collection.mjs";

const ZONES = ["High", "Mid", "Low"];
const SCHEMA_KEYWORDS = new Set(["$ref", "type", "const", "enum", "minLength", "pattern", "minimum", "maximum", "exclusiveMinimum", "minItems", "uniqueItems", "items", "required", "properties", "additionalProperties"]);
const SCHEMA_METADATA_KEYWORDS = new Set(["$schema", "$id", "$defs", "title", "description", "$comment"]);

export function loadPackInputs(root = resolve(dirname(fileURLToPath(import.meta.url)), "../..")) {
  const readJson = (path) => JSON.parse(readFileSync(resolve(root, path), "utf8"));
  return {
    packs: readJson("content/packs.json"),
    stamps: readJson("content/card-stamps.json"),
    schema: readJson("content/packs.schema.json"),
    /** The shared fighters (Characters) live in content/cards.json; nothing else is read from it. */
    fighters: readJson("content/cards.json").cards,
    printed: readJson("content/editions/second-printing/runtime.json").cards,
    collectible: readJson("content/editions/second-printing/collectible.json").cards,
    series: readJson("content/editions/second-printing/series.json").series,
    game: readJson("content/dojo-game.json"),
    modes: readJson("content/modes.json").modes,
    cosmetics: readJson("content/cosmetics.json"),
  };
}

// --- Minimal JSON Schema subset (see packs.schema.json for the keywords it allows) -------------

const typeMatches = (value, type) => {
  if (type === "integer") return Number.isInteger(value);
  if (type === "number") return typeof value === "number" && Number.isFinite(value);
  if (type === "array") return Array.isArray(value);
  if (type === "object") return value !== null && typeof value === "object" && !Array.isArray(value);
  if (type === "null") return value === null;
  return typeof value === type;
};

export function validateSchema(value, schema, root = schema, path = "$") {
  if (schema.$ref) return validateSchema(value, resolveRef(root, schema.$ref), root, path);
  const errors = [];
  const fail = (message) => errors.push(`${path}: ${message}`);
  for (const keyword of Object.keys(schema)) {
    if (!SCHEMA_KEYWORDS.has(keyword) && !SCHEMA_METADATA_KEYWORDS.has(keyword)) fail(`schema uses unsupported keyword "${keyword}"`);
  }
  if (schema.type && !typeMatches(value, schema.type)) return [...errors, `${path}: expected ${schema.type}`];
  if ("const" in schema && value !== schema.const) fail(`must equal ${JSON.stringify(schema.const)}`);
  if (schema.enum && !schema.enum.includes(value)) fail(`must be one of ${schema.enum.join(", ")}`);
  if (typeof value === "string") {
    if (schema.minLength != null && value.length < schema.minLength) fail(`must have at least ${schema.minLength} characters`);
    if (schema.pattern && !new RegExp(schema.pattern).test(value)) fail(`must match ${schema.pattern}`);
  }
  if (typeof value === "number") {
    if (schema.minimum != null && value < schema.minimum) fail(`must be >= ${schema.minimum}`);
    if (schema.maximum != null && value > schema.maximum) fail(`must be <= ${schema.maximum}`);
    if (schema.exclusiveMinimum != null && value <= schema.exclusiveMinimum) fail(`must be > ${schema.exclusiveMinimum}`);
  }
  if (Array.isArray(value)) {
    if (schema.minItems != null && value.length < schema.minItems) fail(`must have at least ${schema.minItems} items`);
    if (schema.uniqueItems && new Set(value.map((item) => JSON.stringify(item))).size !== value.length) fail("items must be unique");
    if (schema.items) value.forEach((item, index) => errors.push(...validateSchema(item, schema.items, root, `${path}[${index}]`)));
  }
  if (typeMatches(value, "object")) {
    for (const key of schema.required ?? []) if (!(key in value)) fail(`missing required "${key}"`);
    for (const [key, child] of Object.entries(value)) {
      const childPath = `${path}.${key}`;
      if (schema.properties?.[key]) errors.push(...validateSchema(child, schema.properties[key], root, childPath));
      else if (schema.additionalProperties === false) fail(`unexpected property "${key}"`);
      else if (typeof schema.additionalProperties === "object") errors.push(...validateSchema(child, schema.additionalProperties, root, childPath));
    }
  }
  return errors;
}

function resolveRef(root, ref) {
  if (!ref.startsWith("#/")) throw new Error(`Only local schema references are supported: ${ref}`);
  return ref.slice(2).split("/").reduce((node, key) => node?.[key], root) ?? (() => { throw new Error(`Unresolved schema reference ${ref}`); })();
}

// --- Domain checks -----------------------------------------------------------------------------

const countBy = (items, keyOf) => items.reduce((counts, item) => counts.set(keyOf(item), (counts.get(keyOf(item)) ?? 0) + 1), new Map());
const duplicates = (values) => [...countBy(values, (value) => value)].filter(([, count]) => count > 1).map(([value]) => value);
const cardZones = (card) => (String(card.zone).trim() === "Any" ? ZONES : String(card.zone ?? "").split(/,\s*/).filter((zone) => ZONES.includes(zone)));

/** A card's family: its `subtype`, or a collectible card's `designType`. */
const familyOf = (card) => card.subtype ?? card.designType;

function context(inputs) {
  const { packs } = inputs;
  // The economy's own catalog (engine/economy/collection.mjs economyCards): fighters, Boss Profiles and the collectible cards.
  const cards = economyCards(packs, { fighters: inputs.fighters, printed: inputs.printed, collectible: inputs.collectible });
  const cardsById = new Map(cards.map((card) => [card.catalogId, card]));
  const collectible = cards.filter((card) => packs.collection.collectibleDecks.includes(card.deck));
  // Every pack and series a card can come from: packs.json's packs and the booster series.
  const sources = [...packs.packs, ...inputs.series.map((entry) => ({ ...entry, kind: "booster" }))];
  const packById = new Map(sources.map((pack) => [pack.id, pack]));
  const everyProfilePacks = packs.packs.filter((pack) => pack.kind === "starter" && pack.grant === "every-profile");
  const cardsOf = (pack) => pack.cards.map((entry) => cardsById.get(entry.catalogId)).filter(Boolean);
  return { ...inputs, cards, cardsById, collectible, sources, packById, everyProfilePacks, cardsOf };
}

function checkUniqueIds(ctx, fail) {
  const { packs } = ctx;
  const groups = {
    "pack or series": ctx.sources, currency: packs.earnRules.currencies,
    diploma: packs.levelTrack.diplomas, "match pool": packs.collection.matchPools, bonus: packs.earnRules.bonuses,
  };
  for (const [label, items] of Object.entries(groups)) for (const id of duplicates(items.map((item) => item.id))) fail(`duplicate ${label} id "${id}"`);
}

function checkCollection(ctx, fail) {
  const { packs, cards, game } = ctx;
  const { collectibleDecks, alwaysAvailableDecks, unlockableDecks, matchPools } = packs.collection;
  if (packs.rulesVersion !== game.rulesVersion) fail(`rulesVersion ${packs.rulesVersion} does not match content/dojo-game.json (${game.rulesVersion})`);
  // The economy's catalog holds the collectible and unlockable decks; the always-available decks are dealt by the
  // printing and never collected, so they are only classified here.
  const catalogDecks = new Set(cards.map((card) => card.deck));
  const classified = [...collectibleDecks, ...alwaysAvailableDecks, ...unlockableDecks];
  for (const deck of [...collectibleDecks, ...unlockableDecks]) if (!catalogDecks.has(deck)) fail(`unknown deck "${deck}"`);
  for (const deck of duplicates(classified)) fail(`deck "${deck}" is listed under more than one of collectible, always available and unlockable`);
  for (const deck of catalogDecks) if (!classified.includes(deck)) fail(`deck "${deck}" is not listed as collectible, always available or unlockable`);
  const unlockableKinds = Object.values(packs.unlockables).map((kind) => kind.deck);
  for (const deck of unlockableKinds) if (!unlockableDecks.includes(deck)) fail(`unlockables deck "${deck}" is not in collection.unlockableDecks`);
  for (const deck of unlockableDecks) if (!unlockableKinds.includes(deck)) fail(`unlockable deck "${deck}" has no unlockables entry`);
  const pooledDecks = matchPools.flatMap((pool) => pool.decks);
  for (const deck of duplicates(pooledDecks)) fail(`deck "${deck}" appears in more than one match pool`);
  for (const deck of collectibleDecks) if (!pooledDecks.includes(deck)) fail(`collectible deck "${deck}" belongs to no match pool`);
  for (const deck of pooledDecks) if (!collectibleDecks.includes(deck)) fail(`match pool deck "${deck}" is not collectible`);
}

function checkBoosterSizes(ctx, fail) {
  const { cardsPerPack } = ctx.packs.boosterRules;
  for (const pack of ctx.sources.filter((candidate) => candidate.kind === "booster")) {
    const size = pack.boosterRules?.cardsPerPack ?? cardsPerPack;
    if (pack.cards.length < size) fail(`booster "${pack.id}" has ${pack.cards.length} cards, fewer than one pack of ${size}`);
  }
}

// Foil Sheets: the draw is paid in an earn-rule currency, and the old foil-order conversion names a card-stamp rung.
function checkFoilOrders(ctx, fail) {
  const draw = ctx.packs.boosterRules.foil?.draw;
  if (draw && !ctx.packs.earnRules.currencies.some((currency) => currency.id === draw.currency)) fail(`foil draw currency "${draw.currency}" is not an earn-rule currency`);
  const rungs = ctx.stamps.ladder.map((rung) => rung.id);
  for (const revision of ctx.packs.levelTrack.previousRevisions ?? []) {
    const conversion = revision.foilOrderConversion;
    if (conversion && !rungs.includes(conversion.stampedFrom)) fail(`previous revision ${revision.revision}: foilOrderConversion.stampedFrom "${conversion.stampedFrom}" is not a card-stamp rung (${rungs.join(", ")})`);
  }
}

function checkMembership(ctx, fail) {
  const { packs, cardsById, collectible } = ctx;
  const entries = ctx.sources.flatMap((pack) => pack.cards.map((entry) => ({ ...entry, pack })));
  for (const entry of entries) {
    const card = cardsById.get(entry.catalogId);
    const where = `${entry.pack.id}: ${entry.catalogId}`;
    if (!card) { fail(`${where} is not a collectible card (content/editions/second-printing/collectible.json)`); continue; }
    if (card.name !== entry.name) fail(`${where} is named "${card.name}", not "${entry.name}"`);
    if (!packs.collection.collectibleDecks.includes(card.deck)) fail(`${where} is in ${card.deck}, which is not collectible`);
  }
  for (const id of duplicates(entries.map((entry) => entry.catalogId))) {
    fail(`${id} is assigned more than once (${entries.filter((entry) => entry.catalogId === id).map((entry) => entry.pack.id).join(", ")})`);
  }
  if (packs.unlockEverything) return;
  const assigned = new Set(entries.map((entry) => entry.catalogId));
  for (const card of collectible) if (!assigned.has(card.catalogId)) fail(`${card.catalogId} (${card.name}) is collectible but in no pack or series`);
}

function checkPackFields(ctx, fail) {
  for (const pack of ctx.sources) {
    if (pack.kind === "starter" && !pack.grant) fail(`starter pack "${pack.id}" needs a grant`);
    if (pack.kind === "booster" && pack.grant) fail(`booster "${pack.id}" cannot have a grant`);
    for (const { reward, where } of completionRewardsOf(pack)) {
      if (pack.kind !== "booster") fail(`starter pack "${pack.id}" cannot have a completion reward`);
      checkReward(ctx, reward, where, fail);
    }
  }
}

function checkStarterPool(ctx, fail) {
  const minimum = ctx.packs.collection.minimumStarterPool;
  const starterPool = ctx.everyProfilePacks.flatMap(ctx.cardsOf);
  if (!ctx.everyProfilePacks.length) fail("no starter pack is granted to every profile");
  const bySubtype = countBy(starterPool, familyOf);
  for (const [subtype, needed] of Object.entries(minimum.subtypes)) {
    const have = bySubtype.get(subtype) ?? 0;
    if (have < needed) fail(`every-profile starter pool has ${have} ${subtype} cards; needs at least ${needed}`);
  }
  const zonesCovered = (subtype) => new Set(starterPool.filter((card) => familyOf(card) === subtype).flatMap(cardZones));
  for (const zone of minimum.attackZones) if (!zonesCovered("Attack").has(zone)) fail(`every-profile starter pool has no ${zone} Attack`);
  for (const zone of minimum.defenseZones) if (!zonesCovered("Defense").has(zone)) fail(`every-profile starter pool has no Defense covering ${zone}`);
}

function checkEarnRules(ctx, fail) {
  const { earnRules } = ctx.packs;
  const currencyIds = new Set(earnRules.currencies.map((currency) => currency.id));
  const checkGrants = (label, grants) => { for (const id of Object.keys(grants)) if (!currencyIds.has(id)) fail(`${label} grants unknown currency "${id}"`); };
  for (const currency of earnRules.currencies) {
    if (("exchangeRate" in currency) !== ("exchangesFor" in currency)) fail(`currency "${currency.id}" needs both exchangeRate and exchangesFor`);
    if (currency.exchangesFor && !currencyIds.has(currency.exchangesFor)) fail(`currency "${currency.id}" exchanges for unknown currency "${currency.exchangesFor}"`);
  }
  for (const [result, grants] of Object.entries(earnRules.matchResults)) checkGrants(`match result "${result}"`, grants);
  for (const bonus of earnRules.bonuses) checkGrants(`bonus "${bonus.id}"`, bonus.grants);
  const modes = new Map((ctx.game.definition.modes ?? []).map((mode) => [mode.id, mode]));
  for (const rule of earnRules.modes) {
    const mode = modes.get(rule.mode);
    if (!mode) { fail(`earn rule names unknown mode "${rule.mode}"`); continue; }
    const stageIds = new Set((mode.boss?.stages ?? []).map((stage) => stage.id));
    for (const stage of Object.keys(rule.stageMeritMultipliers ?? {})) if (!stageIds.has(stage)) fail(`mode "${rule.mode}" has no Boss stage "${stage}"`);
  }
  for (const mode of modes.keys()) if (!earnRules.modes.some((rule) => rule.mode === mode)) fail(`mode "${mode}" has no earn rule`);
  for (const id of duplicates(earnRules.tables.map((table) => table.id))) fail(`duplicate table rule "${id}"`);
}

/** Every Idea Lab idea named in F5 (docs/cleanup/pages-combo-ideas.md) has its one pay rule in earnRules.ideas. */
const IDEA_RULES = ["hiring-round", "quota", "pay-grades", "escalate", "lost-and-found", "office-pool", "office-pool-one-wrong", "rivalry", "job-board-full-board", "job-board-punch-card", "job-board-bonus-clause", "daily-bout", "daily-bout-week", "directed-ladder-floor", "directed-ladder-pass", "directed-ladder-repeat"];

function checkIdeaRules(ctx, fail) {
  const { earnRules } = ctx.packs;
  const rules = earnRules.ideas?.rules;
  if (!rules) return fail("earnRules.ideas is missing: every idea's pay rule lives there (F5)");
  const currencyIds = new Set(earnRules.currencies.map((currency) => currency.id));
  for (const id of duplicates(rules.map((rule) => rule.id))) fail(`duplicate idea rule "${id}"`);
  for (const id of IDEA_RULES) if (!rules.some((rule) => rule.id === id)) fail(`idea "${id}" has no earn rule in earnRules.ideas`);
  for (const rule of rules) {
    const where = `idea rule "${rule.id}"`;
    if (!IDEA_RULES.includes(rule.id)) fail(`${where} is not a known idea (${IDEA_RULES.join(", ")})`);
    for (const [label, grants] of [["grants", rule.grants], ["cost", rule.cost]]) for (const id of Object.keys(grants ?? {})) if (!currencyIds.has(id)) fail(`${where} ${label} unknown currency "${id}"`);
    if (("afterFullPayShare" in rule) && !("fullPayPerDay" in rule)) fail(`${where} has afterFullPayShare but no fullPayPerDay`);
    if (("stakeCapMerit" in rule) !== ("stakeMultiplier" in rule)) fail(`${where} needs both stakeMultiplier and stakeCapMerit`);
    if (!rule.grants && !rule.eventCard && !rule.cost && !rule.stakeMultiplier) fail(`${where} pays, costs and stakes nothing: give it grants, eventCard, cost or stakeMultiplier`);
  }
  checkMeasuredIdeaRules(ctx, rules, fail);
}

/** Guards on the measured numbers (scripts/measure/earn-rules-measure.mjs), so a later edit cannot drift the economy. */
function checkMeasuredIdeaRules(ctx, rules, fail) {
  const byId = new Map(rules.map((rule) => [rule.id, rule]));
  // The Job Board's fees alone sit at the Ladder's Merit an hour (scripts/measure/job-board-measure.mjs), so its bonuses
  // pay no Merit: re-run that measure before giving one Merit.
  for (const id of ["job-board-full-board", "job-board-bonus-clause"]) {
    if (byId.get(id)?.grants?.merit) fail(`idea rule "${id}" pays Merit; the Job Board would pay more than the Ladder an hour (run scripts/measure/job-board-measure.mjs)`);
  }
  const punch = byId.get("job-board-punch-card");
  const foil = ctx.packs.boosterRules.foil?.draw?.currency ?? "foil-sheet";
  if (punch && Object.keys(punch.grants ?? {}).some((id) => id !== foil)) fail(`idea rule "job-board-punch-card" pays a Foil Sheet ("${foil}") only`);
  const win = ctx.packs.earnRules.matchResults.win?.merit ?? 0;
  const escalate = byId.get("escalate");
  if (escalate && escalate.stakeCapMerit > win) fail(`idea rule "escalate" stakeCapMerit ${escalate.stakeCapMerit} is more than one win's Merit (${win})`);
  const hiring = byId.get("hiring-round");
  if (hiring && hiring.fullPayPerDay == null) fail('idea rule "hiring-round" needs a daily full-pay cap (fullPayPerDay)');
}

function checkLevelTrack(ctx, fail) {
  const { levelTrack, earnRules } = ctx.packs;
  const { levels, diplomas } = levelTrack;
  if (!earnRules.currencies.some((currency) => currency.id === levelTrack.currency)) fail(`level track currency "${levelTrack.currency}" is not an earn-rule currency`);
  levels.forEach((entry, index) => {
    if (entry.level !== index + 1) fail(`levels must be numbered 1..${levels.length} in order; found ${entry.level} at position ${index + 1}`);
    if (index === 0 && entry.meritTotal !== 0) fail("level 1 must start at meritTotal 0");
    if (index > 0 && entry.meritTotal <= levels[index - 1].meritTotal) fail(`level ${entry.level} meritTotal must be greater than level ${levels[index - 1].level}`);
  });
  const beltIds = new Set((ctx.game.definition.progression?.belts ?? []).map((belt) => belt.id));
  diplomas.forEach((diploma, index) => {
    if (!beltIds.has(diploma.belt)) fail(`diploma "${diploma.id}" names unknown belt "${diploma.belt}"`);
    if (index === 0 && diploma.fromLevel !== 1) fail("the first diploma must start at level 1");
    if (index > 0 && diploma.fromLevel <= diplomas[index - 1].fromLevel) fail(`diploma "${diploma.id}" must start after "${diplomas[index - 1].id}"`);
    if (diploma.fromLevel > levels.length) fail(`diploma "${diploma.id}" starts beyond the final level`);
  });
  const rewards = trackRewards(ctx.packs);
  rewards.forEach(({ reward, where }) => checkReward(ctx, reward, where, fail));
  // A series opens at its own unlockLevel (series.json); a track reward announces it, at most once and at that level.
  const unlocks = rewards.filter(({ reward }) => reward.kind === "unlock-booster");
  for (const pack of ctx.sources.filter((candidate) => candidate.kind === "booster")) {
    const announced = unlocks.filter(({ reward }) => reward.pack === pack.id);
    if (announced.length > 1) fail(`booster "${pack.id}" is opened ${announced.length} times by the level track; expected at most once`);
    for (const { where, position } of announced) if (position !== pack.unlockLevel) fail(`${where}: "${pack.id}" opens at level ${pack.unlockLevel} (its unlockLevel), not here`);
    if (!announced.length && !Number.isInteger(pack.unlockLevel)) fail(`booster "${pack.id}" has no unlockLevel and no level-track reward opens it`);
  }
  checkForgeSlots(levels, fail);
  checkModes(ctx, rewards, fail);
  checkTrackCosmetics(ctx, fail);
  checkPreviousRevisions(ctx, fail);
}

const QUARTERS = ["25", "50", "75"];
const trackRewards = (packs) => [
  ...packs.levelTrack.levels.flatMap((entry) => entry.rewards.map((reward) => ({ reward, where: `level ${entry.level}`, position: entry.level }))),
  ...packs.levelTrack.levels.flatMap((entry) => QUARTERS.flatMap((quarter) => (entry.quarters?.[quarter] ?? []).map((reward) => ({ reward, where: `level ${entry.level} at ${quarter}%`, position: entry.level + Number(quarter) / 100 })))),
  ...packs.levelTrack.afterFinalLevel.rewards.map((reward) => ({ reward, where: "afterFinalLevel" })),
];

const allRewards = (ctx) => [
  ...trackRewards(ctx.packs),
  ...ctx.sources.flatMap(completionRewardsOf),
  ...(ctx.packs.secondPrinting?.mirrorCompletionRewards ?? []).map((reward) => ({ reward, where: "secondPrinting mirrorCompletionRewards" })),
];

/** A series' completion rewards: its list, or the single reward older files carry. */
function completionRewardsOf(pack) {
  const rewards = pack.completionRewards ?? (pack.completionReward ? [pack.completionReward] : []);
  return rewards.map((reward, index) => ({ reward, where: `${pack.id} completion reward ${index + 1}` }));
}

const REWARD_FIELDS = {
  "booster-ticket": ["count"], "unlock-booster": ["pack"],
  "unlock-character": ["catalogId", "name"], "unlock-boss": ["catalogId", "name"], cosmetic: ["id"], title: ["id"],
  "unlock-edition": ["edition", "name"], "forge-slot": ["slot"], "gold-star": ["count"], "foil-sheet": ["count"], "unlock-mode": ["mode"],
};
/** Fields a reward kind may carry besides the ones it needs. */
const REWARD_OPTIONAL = { "unlock-character": ["comingSoon"] };
const EDITION_IDS = new Set(["first-printing", "second-printing"]);
const UNLOCK_KINDS = { "unlock-character": "characters", "unlock-boss": "bosses" };

/** Forge Five slots (forge-slot rewards) open in order, 1, 2, 3..., each on one level, slot 1 with the Forge itself. */
function checkForgeSlots(levels, fail) {
  const opened = levels.flatMap((entry) => entry.rewards.filter((reward) => reward.kind === "forge-slot").map((reward) => ({ slot: reward.slot, level: entry.level })));
  opened.forEach((entry, index) => { if (entry.slot !== index + 1) fail(`forge-slot rewards must open slots 1, 2, 3... in level order; slot ${entry.slot} at level ${entry.level}`); });
  const forge = levels.find((entry) => entry.rewards.some((reward) => reward.kind === "unlock-mode" && reward.mode === "forge"))?.level ?? 1;
  if (opened.length && opened[0].level !== forge) fail(`forge-slot 1 must open with the Card Forge (level ${forge}), so every player who reaches the Forge has a slot`);
}

/** Every mode in content/modes.json opens on the track: each id it answers to (its own and the retired ids it `absorbs`)
 *  at most once, and at least one of them; every unlock-mode reward names a known mode or an absorbed one. */
function checkModes(ctx, rewards, fail) {
  const idsOf = (mode) => [mode.id, ...(mode.absorbs ?? [])];
  const known = new Set(ctx.modes.flatMap(idsOf));
  const opened = rewards.filter(({ reward }) => reward.kind === "unlock-mode");
  for (const { reward, where } of opened) if (!known.has(reward.mode)) fail(`${where}: unknown mode "${reward.mode}" (content/modes.json)`);
  for (const mode of ctx.modes) {
    for (const id of idsOf(mode)) {
      const times = opened.filter(({ reward }) => reward.mode === id).length;
      if (times > 1) fail(`mode "${id}" is opened ${times} times by the level track; expected once at most`);
    }
    if (!opened.some(({ reward }) => idsOf(mode).includes(reward.mode))) fail(`mode "${mode.id}" is never opened by the level track`);
  }
  for (const { reward, where } of opened) if (where.includes("%")) fail(`${where}: a mode opens on a level-up, not a quarter milestone`);
}

/** A cosmetic or title on the track is in content/cosmetics.json at the same position (7.75: Level 7 at 75%). */
function checkTrackCosmetics(ctx, fail) {
  const catalog = ["cardBacks", "matFrames", "boardTokens", "titles"].flatMap((slot) => ctx.cosmetics[slot] ?? []);
  const byId = new Map(catalog.map((item) => [item.id, item]));
  for (const { reward, where, position } of trackRewards(ctx.packs).filter(({ reward }) => reward.kind === "cosmetic" || reward.kind === "title")) {
    if (position === undefined) continue;
    const item = byId.get(reward.id);
    if (!item) fail(`${where}: ${reward.id} is not in content/cosmetics.json`);
    else if (item.level !== position) fail(`${where}: ${reward.id} is at level ${item.level} in content/cosmetics.json, not ${position}`);
  }
}

/** An earlier track lists one Merit total per level, rising, from 0. */
function checkPreviousRevisions(ctx, fail) {
  const { levelTrack } = ctx.packs;
  for (const revision of levelTrack.previousRevisions ?? []) {
    if (revision.revision >= (levelTrack.curveRevision ?? 1)) fail(`previous revision ${revision.revision} is not older than curveRevision ${levelTrack.curveRevision}`);
    const totals = revision.meritTotals;
    if (totals[0] !== 0 || totals.some((total, index) => index > 0 && total <= totals[index - 1])) fail(`previous revision ${revision.revision}: meritTotals must start at 0 and rise`);
  }
}

function checkReward(ctx, reward, where, fail) {
  const needs = REWARD_FIELDS[reward.kind];
  for (const field of needs) if (!(field in reward)) fail(`${where}: ${reward.kind} reward needs "${field}"`);
  if (!needs) return fail(`${where}: unknown reward kind "${reward.kind}"`);
  const optional = REWARD_OPTIONAL[reward.kind] ?? [];
  for (const field of Object.keys(reward)) if (field !== "kind" && !needs.includes(field) && !optional.includes(field)) fail(`${where}: ${reward.kind} reward does not take "${field}"`);
  if (reward.kind === "unlock-booster" && ctx.packById.get(reward.pack)?.kind !== "booster") fail(`${where}: "${reward.pack}" is not a booster`);
  if (reward.kind === "unlock-edition" && !EDITION_IDS.has(reward.edition)) fail(`${where}: unknown edition "${reward.edition}"`);
  // A fighter still being written reserves its ID and is checked once its card exists (the flag is then ignored).
  if (reward.comingSoon && !ctx.cardsById.has(reward.catalogId)) return;
  if (UNLOCK_KINDS[reward.kind] && reward.catalogId) checkCardRef(ctx, reward, ctx.packs.unlockables[UNLOCK_KINDS[reward.kind]].deck, where, fail);
}

function checkCardRef(ctx, ref, deck, where, fail) {
  const card = ctx.cardsById.get(ref.catalogId);
  if (!card) return fail(`${where}: ${ref.catalogId} is not a known fighter or Boss Profile`);
  if (card.name !== ref.name) fail(`${where}: ${ref.catalogId} is named "${card.name}", not "${ref.name}"`);
  if (card.deck !== deck) fail(`${where}: ${ref.catalogId} is in ${card.deck}, not ${deck}`);
}

// Every Character and Boss Profile is available from the start or unlocked by exactly one reward,
// and the starting sets are enough to play every mode.
function checkUnlockables(ctx, fail) {
  const { unlockables } = ctx.packs;
  const rewards = allRewards(ctx);
  for (const [kind, entry] of Object.entries(unlockables)) {
    entry.starting.forEach((ref) => checkCardRef(ctx, ref, entry.deck, `unlockables.${kind}.starting`, fail));
    const unlockKind = Object.keys(UNLOCK_KINDS).find((rewardKind) => UNLOCK_KINDS[rewardKind] === kind);
    const sources = [
      ...entry.starting.map((ref) => ({ id: ref.catalogId, where: "starting" })),
      ...rewards.filter(({ reward }) => reward.kind === unlockKind).map(({ reward, where }) => ({ id: reward.catalogId, where })),
    ];
    for (const id of duplicates(sources.map((source) => source.id))) fail(`${id} is made available more than once (${sources.filter((source) => source.id === id).map((source) => source.where).join(", ")})`);
    if (ctx.packs.unlockEverything) continue;
    const available = new Set(sources.map((source) => source.id));
    for (const card of ctx.cards.filter((candidate) => candidate.deck === entry.deck)) if (!available.has(card.catalogId)) fail(`${card.catalogId} (${card.name}) is neither starting nor unlocked by any reward`);
  }
  checkStartingRosters(ctx, fail);
}

function checkStartingRosters(ctx, fail) {
  const modes = ctx.game.definition.modes ?? [];
  const largestRoster = Math.max(1, ...modes.map((mode) => mode.roster?.size ?? 1));
  const characters = ctx.packs.unlockables.characters.starting;
  if (characters.length < largestRoster) fail(`only ${characters.length} starting Characters; the largest roster needs ${largestRoster}`);
  const bosses = ctx.packs.unlockables.bosses.starting.map((ref) => ctx.cardsById.get(ref.catalogId)).filter(Boolean);
  for (const mode of modes.filter((candidate) => candidate.boss?.stages?.length)) {
    const fits = mode.boss.stages.map((stage) => bosses.filter((boss) => (boss.tags ?? []).includes(stage.stageFit)));
    if (!hasDistinctAssignment(fits)) fail(`mode "${mode.id}" cannot field a different starting Boss Profile for every stage (${mode.boss.stages.map((stage) => stage.stageFit).join(", ")})`);
  }
}

/** True when each slot can take a different candidate (a tiny bipartite matching by backtracking). */
function hasDistinctAssignment(candidatesPerSlot, used = new Set(), slot = 0) {
  if (slot === candidatesPerSlot.length) return true;
  return candidatesPerSlot[slot].some((candidate) => !used.has(candidate) && hasDistinctAssignment(candidatesPerSlot, new Set([...used, candidate]), slot + 1));
}

function summarize(ctx) {
  return ctx.sources.map((pack) => ({
    id: pack.id,
    kind: pack.kind,
    cards: pack.cards.length,
    subtypes: Object.fromEntries(countBy(ctx.cardsOf(pack), familyOf)),
    completionReward: completionRewardsOf(pack).find(({ reward }) => reward.kind === "unlock-character")?.reward.name ?? null,
  }));
}

/** Returns { errors, summary }. An empty errors list means content/packs.json is valid. */
export function checkPacks(inputs) {
  const schemaErrors = validateSchema(inputs.packs, inputs.schema);
  if (schemaErrors.length) return { errors: schemaErrors, summary: [] };
  const ctx = context(inputs);
  const errors = [];
  const fail = (message) => errors.push(message);
  for (const check of [checkUniqueIds, checkCollection, checkBoosterSizes, checkFoilOrders, checkMembership, checkPackFields, checkUnlockables, checkStarterPool, checkEarnRules, checkIdeaRules, checkLevelTrack]) check(ctx, fail);
  return { errors, summary: summarize(ctx) };
}

function main() {
  const inputs = loadPackInputs();
  const { errors, summary } = checkPacks(inputs);
  if (errors.length) {
    console.error(`content/packs.json failed ${errors.length} check(s):`);
    for (const error of errors) console.error(`  - ${error}`);
    process.exit(1);
  }
  const collectible = summary.reduce((total, pack) => total + pack.cards, 0);
  const { characters, bosses } = inputs.packs.unlockables;
  console.log(`content/packs.json (${inputs.packs.status}) is valid: ${summary.length} packs and series, ${collectible} collectible cards each assigned once; ${characters.starting.length} starting Characters, ${bosses.starting.length} starting Boss Profiles.`);
  for (const pack of summary) console.log(`  ${pack.kind.padEnd(8)} ${pack.id.padEnd(32)} ${String(pack.cards).padStart(3)} cards${pack.completionReward ? `  completion: ${pack.completionReward}` : ""}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
