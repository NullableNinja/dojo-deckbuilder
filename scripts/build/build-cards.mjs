// Second Printing, Phase 2: builds the edition pack from the combat-v3 card models and reports what the engine can
// run. Reads content/editions/second-printing/source/published-models.json (all 646 redesigned cards) and writes
// content/editions/second-printing/:
//   cards.json     the cards in the engine's catalog shape (types, costs, stats, rules, art references)
//   effects.json   each card's effect program by catalog ID, exactly as authored
//   coverage.json  per card: runs, or what blocks it; per type totals; the custom resolvers grouped by shape
//   manifest.json  source hash, counts, vocabulary
//   runtime.json   the cards the browser deals (every card that runs, Boss pieces included) and their programs
//   modes.json     what still keeps each Second Printing engine mode from being dealt (the edition policy reads it)
// It fails on anything the authoring contract does not allow (unknown trigger, action, target or status) and on
// duplicate IDs, so a bad batch never reaches the game.  Run: node scripts/build/build-cards.mjs [--check]
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dropInEntries, modelsWithErrata } from "../../engine/content/drop-ins.mjs";
import { readDropIns } from "../drop-ins/read.mjs";
import { loadGameData } from "../../engine/rules-loader.mjs";
import { createSecondPrintingData, editionAttackTags, programReasons } from "../../engine/game.mjs";
import { secondPrintingReadiness } from "../../engine/game-factory.mjs";
import { readPlannedBossFights } from "../lib/planned-boss-fights.mjs";

const SOURCE = "content/editions/second-printing/source/published-models.json";
const CONTRACT = "content/editions/second-printing/source/authoring-contract.json";
const CARD_IDS = "content/additions/card-ids.json";
const OUT = "content/editions/second-printing";
const checkOnly = process.argv.includes("--check");

const sourceText = readFileSync(SOURCE, "utf8");
// Rarity is authored with the shared effects (content/editions/second-printing/source/shared-effects-cards.json), not in the combat-v3 models.
const RARITY_SOURCE = "content/editions/second-printing/source/shared-effects-cards.json";
const rarityById = new Map(JSON.parse(readFileSync(RARITY_SOURCE, "utf8")).map((card) => [card.catalogId, card.rarity]));
const contract = JSON.parse(readFileSync(CONTRACT, "utf8"));
const vocabulary = { triggers: new Set(contract.effectProgram.triggers), actions: new Set(contract.effectProgram.actions), targets: new Set(contract.effectProgram.targets), statuses: new Set(Object.keys(contract.statuses)) };
const models = withErrata([...JSON.parse(sourceText).models, ...dropInModels()]);

/** The models with every card errata dropped in content/additions/errata/ laid over (engine/content/drop-ins.mjs); an
 * errata whose new program needs a new engine rule waits outside the build (content:check names the rule). */
function withErrata(list) {
  return modelsWithErrata(list, readDropIns("errata"), (set) => inContract(set.effectProgram ?? []));
}

/**
 * The cards dropped in content/additions/cards/ (docs/content/README.md), read last, after the published models. A card
 * joins once it has a catalog ID (in the file, or reserved in content/additions/card-ids.json by content:check --assign)
 * and asks only for triggers, actions and statuses the contract knows; one that needs a new engine rule waits outside
 * the build (npm run content:check names the rule). A card that is in the contract but blocked is built and not dealt,
 * like any other blocked card.
 */
/** Does a program ask only for triggers, actions and statuses the authoring contract knows? */
function inContract(node) {
  if (Array.isArray(node)) return node.every(inContract);
  if (!node || typeof node !== "object") return true;
  if (typeof node.trigger === "string" && !vocabulary.triggers.has(node.trigger)) return false;
  if (typeof node.action === "string" && !vocabulary.actions.has(node.action)) return false;
  if (typeof node.status === "string" && !vocabulary.statuses.has(node.status)) return false;
  return Object.values(node).every(inContract);
}

function dropInModels() {
  const ledger = existsSync(CARD_IDS) ? JSON.parse(readFileSync(CARD_IDS, "utf8")) : {};
  return dropInEntries(readDropIns("cards")).map(({ entry }) => entry)
    .filter((entry) => entry && typeof entry.name === "string" && (entry.catalogId ?? ledger[entry.name]) && inContract(entry.effectProgram))
    .map(({ catalogId, ...entry }) => ({ ...entry, id: `drop-in:${catalogId ?? ledger[entry.name]}`, sourceCatalogId: catalogId ?? ledger[entry.name] }));
}

// Redesigned types onto the engine's cardType / subtype pairs (app/data/cards.json).
const TYPES = {
  Attack: ["Technique", "Attack"], Defense: ["Technique", "Defense"], Kata: ["Technique", "Kata"],
  Consumable: ["Item", "Consumable"], Weapon: ["Item", "Weapon"], Armor: ["Item", "Defense Equipment"], Gear: ["Item", "Gear"], "Reaction Item": ["Item", "Reaction Item"],
  "Learned Combo": ["Combo", "Learned Combo"], Location: ["Location", "Location"], Fighter: ["Character", "Fighter"],
  "Boss Attack": ["Boss", "Boss Attack"], "Boss Defense": ["Boss", "Boss Defense"], "Boss Profile": ["Boss", "Boss Profile"], "Boss Stage": ["Boss", "Boss Stage"], "Boss Technique": ["Boss", "Boss Technique"],
  Junk: ["Starter", "Junk"],
};
// Rail labels onto the engine's stat names.
const STAT = { "ATK BONUS": "Attack Bonus", "ARMOR DEF": "Guard", "Armor DEF": "Guard", HANDS: "Hands", SLOT: "Slot", Slot: "Slot", QUALITY: "Quality", Quality: "Quality", Intensity: "Intensity", Exit: "Exit", MOMENTUM: "Momentum", WINDOW: "Window", Window: "Window", "Play limit": "Play limit", Disposal: "Disposal", HP: "HP", ATK: "ATK", DEF: "DEF", SPEED: "Speed", Speed: "Speed", "ATK / DEF": "ATK / DEF", "Reduce damage": "Reduce damage", Guard: "Guard", "HP Solo / Co-op": "HP Solo / Co-op", "Boss ATK+": "Boss ATK+" };
const SKIP_RAIL = new Set(["BUY", "Power", "Zone"]);

/**
 * A retained starter with no Technique effect whose whole printed text is a core rule the engine runs: the authors
 * mark it `mechanicallyRetainedCore` with an empty program, the canonical starter deck deals it, and a rule of the
 * canonical definition names it (Bad Habit: `economy.badHabitFocus`, "discard 1 Bad Habit in your Yell for 1 Focus").
 */
const canonicalDefinition = JSON.parse(readFileSync("content/dojo-game.json", "utf8"));
const coreRules = new Map(Object.entries(canonicalDefinition.definition.economy ?? {}).filter(([, rule]) => rule?.catalogId).map(([name, rule]) => [rule.catalogId, `economy.${name}`]));
const starterDeck = new Set((canonicalDefinition.definition.starterDeck ?? []).map((entry) => entry.catalogId));
/** The core rule a card's whole text is, or null. */
const coreRuleOf = (model) => model.mechanicallyRetainedCore === true && (!Array.isArray(model.effectProgram) || !model.effectProgram.length)
  && starterDeck.has(model.sourceCatalogId) ? coreRules.get(model.sourceCatalogId) ?? null : null;

const errors = [];
const extensions = {};
const fail = (id, message) => errors.push(`${id}: ${message}`);

/** Everything a program asks of the engine, and anything outside the contract. */
function requirements(model) {
  const need = { triggers: new Set(), actions: new Set(), targets: new Set(), statuses: new Set(), conditions: new Set(), resolvers: new Set() };
  const walk = (node) => {
    if (Array.isArray(node)) { node.forEach(walk); return; }
    if (!node || typeof node !== "object") return;
    if (typeof node.trigger === "string") { need.triggers.add(node.trigger); if (!vocabulary.triggers.has(node.trigger)) fail(model.sourceCatalogId, `unknown trigger ${node.trigger}`); }
    if (typeof node.action === "string") { need.actions.add(node.action); if (!vocabulary.actions.has(node.action)) fail(model.sourceCatalogId, `unknown action ${node.action}`); }
    // Targets outside the contract are not build errors: they block the card and are listed for the authors to ratify.
    if (typeof node.target === "string") { need.targets.add(node.target); if (!vocabulary.targets.has(node.target)) (extensions[node.target] ??= []).push(model.sourceCatalogId); }
    if (typeof node.status === "string") { need.statuses.add(node.status); if (!vocabulary.statuses.has(node.status)) fail(model.sourceCatalogId, `unknown status ${node.status}`); }
    if (typeof node.kind === "string" && (node.operator !== undefined || node.value !== undefined || node.status !== undefined || node.amount !== undefined || node.target !== undefined)) need.conditions.add(node.kind);
    if (node.options && typeof node.options === "object" && typeof node.options.resolver === "string") need.resolvers.add(node.options.resolver);
    for (const value of Object.values(node)) walk(value);
  };
  walk(model.effectProgram);
  return need;
}

function stats(model) {
  const out = {};
  if (model.power !== undefined && model.power !== null) out["Attack Power"] = String(model.power);
  if (model.guard !== undefined && model.guard !== null) out.Guard = String(model.guard);
  for (const entry of [...(model.rail ?? []), ...(model.fullRail ?? [])]) {
    if (SKIP_RAIL.has(entry.label)) continue;
    // Only labels the engine knows become stats; card-face summaries ("Apply", "Clear"...) stay in the rail for display.
    const name = STAT[entry.label];
    if (name && out[name] === undefined) out[name] = String(entry.value);
  }
  return out;
}

const seenIds = new Set(), seenCatalog = new Set();
const cards = [], effects = {}, perCard = [];
// The Attack tags a Second Printing table can play: its Attacks and the retained starter deck (as the engine deals them).
const baseData = await loadGameData();
const attackTags = editionAttackTags([...baseData.cards.filter((card) => starterDeck.has(card.catalogId)), ...models.map((model) => ({ designType: model.type, tags: model.tags ?? [] }))]);
for (const model of models) {
  const catalogId = model.sourceCatalogId;
  if (seenIds.has(model.id)) fail(model.id, "duplicate model id"); seenIds.add(model.id);
  if (seenCatalog.has(catalogId)) fail(catalogId, "duplicate catalog id"); seenCatalog.add(catalogId);
  const type = TYPES[model.type];
  if (!type) { fail(catalogId, `unmapped type ${model.type}`); continue; }
  const card = {
    catalogId, id: model.id, name: model.name, cardType: type[0], subtype: type[1], designType: model.type,
    fpCost: model.cost ?? null,
    // Common, Rare or Starter: what the Care Package house rule draws by (engine/economy/opening-pack.mjs).
    ...(rarityById.get(catalogId) ? { rarity: rarityById.get(catalogId) } : {}),
    // R45/R46: a Weapon's or Armor's Wear price, charged instead under the Durability house rule (only where it differs).
    ...(model.costByHouseRule ? { fpCostByHouseRule: { ...model.costByHouseRule } } : {}),
    focusValue: model.focus ?? null, zone: model.zone ?? null, timing: model.timing ?? null,
    stats: stats(model), rail: [...(model.rail ?? model.fullRail ?? [])].map(({ label, value, role }) => ({ label, value, role })), tags: model.tags ?? [], archetypes: model.archetypes ?? [],
    triggerLabel: model.triggerLabel ?? null, limitLabel: model.limitLabel ?? null,
    rulesText: model.rules ?? "", reminder: model.reminder ?? null, flavorText: model.flavor ?? null,
    decision: model.decision ?? null, weakness: model.weakness ?? null, ruling: model.ruling ?? null, example: model.example ?? null,
    art: { file: model.artFile ?? null, castIds: model.artCastIds ?? [], mode: model.artMode ?? null, needsRevision: Boolean(model.artNeedsRevision) },
    // A Boss Profile written for a later Boss rules revision is dealt only under it (docs/boss-encounter-v2.md).
    ...(model.bossRevision ? { bossRevision: model.bossRevision } : {}),
    ...(model.type === "Learned Combo" ? { combo: { requirements: model.requirements ?? null, sequenceRequired: model.sequenceRequired ?? null, activationWindow: model.activationWindow ?? null, activationMomentum: model.activationMomentum ?? null, activationFocus: model.activationFocus ?? null, comboMode: model.comboMode ?? null },
      // The authors' disclosure: a "partial-proposed" program leaves part of the printed payoff out, so it never runs.
      ...(model.effectProgramCoverage ? { programCoverage: model.effectProgramCoverage } : {}) } : {}),
    edition: "second-printing",
  };
  cards.push(card);
  const program = Array.isArray(model.effectProgram) && model.effectProgram.length ? model.effectProgram : null;
  if (program) effects[catalogId] = program;
  const need = requirements(model);
  // The interpreter's own inspection decides: one unsupported clause blocks the card (engine/effects/effect-program.mjs), and a
  // Boss piece also needs the Boss host to reach every operation (engine/bosses/boss-procedures.mjs).
  const blockers = program ? programReasons(card, program, attackTags) : [];
  const coreRule = program ? null : coreRuleOf(model);
  const status = model.type === "Fighter" ? "locked" : !program ? (coreRule ? "runs" : "unprogrammed") : blockers.length ? "blocked" : "runs";
  perCard.push({ catalogId, name: model.name, type: model.type, status, blockers, ...(coreRule ? { coreRule } : {}), needs: Object.fromEntries(Object.entries(need).map(([kind, set]) => [kind, [...set].sort()])) });
}

// The custom resolvers grouped by shape (a first pass by name, to plan Phase 4; each group is reviewed before coding).
const SHAPES = [
  ["zone and target permissions", /zone|Zone|target|Target|Fighters?\b|opposing/],
  ["equipment choices", /Equipment|Armor|Gear|Weapon|equip|Equip/],
  ["deck, hand and selection", /select|Select|reveal|Reveal|search|Search|Top|top|Hand|hand|deck|Deck|discard|Discard|reserve|Reserve|bottom|Bottom/],
  ["strikes and attacks", /Strike|strike|Attack|attack|repeat|Repeat|copy|Copy|Reversal|reversal/],
  ["damage and protection", /Damage|damage|HP|Block|block|Defense|defense|Guard|guard|Barrier/],
  ["counters, records and economy", /count|Count|record|Record|Focus|focus|Momentum|momentum|Tempo|tempo|cost|Cost/],
];
const resolverCards = new Map();
for (const card of perCard) for (const resolver of card.needs.resolvers) resolverCards.set(resolver, [...(resolverCards.get(resolver) ?? []), card.catalogId]);
const shapes = {};
for (const [resolver, ids] of [...resolverCards].sort((a, b) => a[0].localeCompare(b[0]))) {
  const shape = SHAPES.find(([, pattern]) => pattern.test(resolver))?.[0] ?? "other";
  (shapes[shape] ??= []).push({ resolver, cards: ids });
}

const byType = {};
for (const card of perCard) { const entry = byType[card.type] ??= { total: 0, runs: 0, blocked: 0, unprogrammed: 0, locked: 0 }; entry.total += 1; entry[card.status] += 1; }
const totals = perCard.reduce((sum, card) => { sum[card.status] += 1; return sum; }, { runs: 0, blocked: 0, unprogrammed: 0, locked: 0 });
// What would unblock the most cards next: each missing piece and how many blocked cards need it.
const demand = {};
for (const card of perCard.filter((entry) => entry.status === "blocked")) for (const blocker of card.blockers) demand[blocker] = (demand[blocker] ?? 0) + 1;
const nextMostWanted = Object.entries(demand).sort((a, b) => b[1] - a[1]).slice(0, 40).map(([piece, cardsBlocked]) => ({ piece, cardsBlocked }));
// The order that makes the most cards fully runnable soonest: repeatedly the piece that is the last thing standing
// between the most cards and running (ties: the piece more blocked cards need). Most pieces serve one card, so this is
// the honest work plan: each step names how many cards it finishes.
function unlockPlan(blocked, steps = 60) {
  const done = new Set(), plan = [];
  let unlocked = 0;
  for (let step = 0; step < steps; step += 1) {
    const remaining = blocked.map((card) => card.blockers.filter((piece) => !done.has(piece))).filter((left) => left.length);
    const last = {}, wanted = {};
    for (const left of remaining) { for (const piece of left) wanted[piece] = (wanted[piece] ?? 0) + 1; if (left.length === 1) last[left[0]] = (last[left[0]] ?? 0) + 1; }
    const best = Object.keys(last).sort((a, b) => last[b] - last[a] || wanted[b] - wanted[a])[0];
    if (!best) break;
    done.add(best); unlocked += last[best];
    plan.push({ piece: best, finishes: last[best], runnableAfter: unlocked });
  }
  return plan;
}
const unlockOrder = unlockPlan(perCard.filter((entry) => entry.status === "blocked"));

if (errors.length) { console.error(`Second Printing build failed:\n  ${errors.join("\n  ")}`); process.exit(1); }
const sha256 = createHash("sha256").update(sourceText).digest("hex");
const summary = `Second Printing: ${cards.length} cards, ${Object.keys(effects).length} programs. Runs ${totals.runs}, blocked ${totals.blocked}, unprogrammed ${totals.unprogrammed}, fighters locked ${totals.locked}. ${resolverCards.size} custom resolvers in ${Object.keys(shapes).length} shapes. Source ${sha256.slice(0, 12)}.`;
if (checkOnly) { console.log(summary); process.exit(0); }
mkdirSync(OUT, { recursive: true });
const write = (name, value) => writeFileSync(`${OUT}/${name}`, `${JSON.stringify(value, null, ["coverage.json", "manifest.json", "modes.json"].includes(name) ? 2 : 0)}\n`);
write("cards.json", { schemaVersion: 1, edition: "second-printing", cards });
write("effects.json", { schemaVersion: 1, edition: "second-printing", programs: effects });
write("coverage.json", { schemaVersion: 1, totals, byType, nextMostWanted, unlockOrder, contractExtensions: Object.entries(extensions).map(([target, ids]) => ({ kind: "target", name: target, cards: [...new Set(ids)] })), resolverShapes: shapes, cards: perCard });
// The runtime pack the browser plays with: only Market cards, Locations, Learned Combos and Boss pieces whose whole
// program runs (small, imported by the mat), and how Combos are learned and paid for (learned-combos.json, authored by
// hand). Boss pieces are dealt only to a Boss fight's pools (engine/bosses/boss-game.mjs), never to the Market. A
// Combo's long authoring policy (combo.comboMode) stays out of the pack: no rule reads it.
const DEALT_TYPES = new Set(["Attack", "Defense", "Kata", "Consumable", "Weapon", "Armor", "Gear", "Reaction Item", "Location", "Learned Combo", "Boss Profile", "Boss Stage", "Boss Attack", "Boss Defense", "Boss Technique"]);
// A retained starter whose whole text is a core rule (Bad Habit) travels with the dealt starters, so the starter deck
// shows its Second Printing face (engine/game.mjs starterOverlay).
const running = perCard.filter((card) => card.status === "runs" && (DEALT_TYPES.has(card.type) || card.coreRule)).map((card) => card.catalogId);
const runtimeCard = (card) => card.combo ? { ...card, combo: Object.fromEntries(Object.entries(card.combo).filter(([key]) => key !== "comboMode")) } : card;
const learnedCombos = JSON.parse(readFileSync(`${OUT}/learned-combos.json`, "utf8"));
// The printing's Tempo rule (hand-authored tempo.json, without its comment): createSecondPrintingData lays it over turn.tempo.
const { $comment: _tempoNote, ...tempo } = JSON.parse(readFileSync(`${OUT}/tempo.json`, "utf8"));
write("runtime.json", { schemaVersion: 1, edition: "second-printing", source: sha256, cards: cards.filter((card) => running.includes(card.catalogId)).map(runtimeCard), programs: Object.fromEntries(running.map((id) => [id, effects[id]])), learnedCombos, tempo });
const statuses = { schemaVersion: 1, edition: "second-printing", statuses: contract.statuses, removed: contract.removedActiveStatuses ?? [] };
write("statuses.json", statuses);
// What the collection deals in packs (engine/economy/collection.mjs mirrors each First Printing booster): every printed card
// a player can own, under its own collection key ("SP:" + catalog ID), small enough for the main bundle.
const DECK_OF = { Attack: "Technique Deck", Defense: "Technique Deck", Kata: "Technique Deck", Consumable: "Item Deck", Weapon: "Item Deck", Armor: "Item Deck", Gear: "Item Deck", "Reaction Item": "Item Deck", "Learned Combo": "Combo Deck", Location: "Location Deck" };
write("collectible.json", { schemaVersion: 1, edition: "second-printing", keyPrefix: "SP:", cards: cards.filter((card) => DECK_OF[card.designType] && !card.catalogId.startsWith("DDB-STA-")).map((card) => ({ catalogId: `SP:${card.catalogId}`, sourceCatalogId: card.catalogId, name: card.name, designType: card.designType, deck: DECK_OF[card.designType], edition: "second-printing", rulesText: card.rulesText ?? "", tags: card.tags ?? [], zone: card.zone ?? null, flavorText: card.flavorText ?? "" })) });
write("manifest.json", { schemaVersion: 1, edition: "second-printing", source: SOURCE, sha256, counts: { cards: cards.length, programs: Object.keys(effects).length, customResolvers: resolverCards.size }, vocabulary: { triggers: [...vocabulary.triggers], actions: [...vocabulary.actions], targets: [...vocabulary.targets], statuses: [...vocabulary.statuses] } });
// What still keeps each Second Printing mode from being dealt (engine/game-factory.mjs), from the runtime pack the
// browser deals, with every Boss fight content plans by catalog ID (scripts/lib/planned-boss-fights.mjs). The edition policy
// (app/play/edition-policy.ts) deals the First Printing in a mode that still waits.
const runtimeData = createSecondPrintingData(await loadGameData(), { cards: cards.filter((card) => running.includes(card.catalogId)), programs: Object.fromEntries(running.map((id) => [id, effects[id]])), statuses, learnedCombos, tempo });
const readiness = secondPrintingReadiness(runtimeData, { bossFights: readPlannedBossFights() });
write("modes.json", { schemaVersion: 1, edition: "second-printing", source: sha256, waitsFor: readiness });
const bossReasons = readiness["dojo-drama"];
// A readable summary next to the JSON, for people following along.
const table = (rows, head) => [`| ${head.join(" | ")} |`, `|${head.map(() => "---").join("|")}|`, ...rows.map((row) => `| ${row.join(" | ")} |`)].join("\n");
writeFileSync(`${OUT}/COVERAGE.md`, [
  "# Second Printing coverage",
  "",
  "Generated by `node scripts/build/build-cards.mjs` from `content/editions/second-printing/source/published-models.json`. Do not edit by hand.",
  "",
  "A card **runs** when the engine can execute every piece of its effect program (`inspectCardProgram` in `engine/effects/effect-program.mjs`; a Boss piece also needs the Boss host to reach every operation, `bossHostReasons` in `engine/bosses/boss-procedures.mjs`). Only cards that run can enter the Second Printing Market (docs/second-printing-plan.md).",
  "",
  `**${totals.runs} run · ${totals.blocked} blocked · ${totals.unprogrammed} not yet programmed · ${totals.locked} fighters locked to their existing abilities** (of ${cards.length}).`,
  "",
  "## By card type",
  "",
  table(Object.entries(byType).sort((a, b) => b[1].total - a[1].total).map(([type, entry]) => [type, entry.total, entry.runs, entry.blocked, entry.unprogrammed, entry.locked]), ["Type", "Cards", "Runs", "Blocked", "Unprogrammed", "Locked"]),
  "",
  "## Boss fights",
  "",
  "A Second Printing Boss fight is dealt only once its whole ladder runs: every Stage card, a running Boss Profile for every stage, and the full shared Arsenal (`bossReadiness` in `engine/bosses/boss-game.mjs`), and every fight Story Mode and the Case Files plan by catalog ID can seat its Profiles and encounters (`plannedFightReasons`, `scripts/lib/planned-boss-fights.mjs`; docs/second-printing-bosses-plan.md).",
  "",
  bossReasons.length ? `Not yet:\n\n${bossReasons.map((reason) => `- ${reason}`).join("\n")}` : "Ready: every piece of the ladder runs.",
  "",
  "## What to build next",
  "",
  "Each missing engine piece and how many blocked cards need it.",
  "",
  table(nextMostWanted.slice(0, 25).map(({ piece, cardsBlocked }) => [`\`${piece}\``, cardsBlocked]), ["Engine piece", "Cards waiting"]),
  "",
  "## Unlock order",
  "",
  "The pieces to build in order so the most blocked cards become fully runnable soonest. Each step finishes the cards whose last missing piece it is; most pieces serve a single card.",
  "",
  table(unlockOrder.slice(0, 40).map(({ piece, finishes, runnableAfter }, index) => [index + 1, `\`${piece}\``, `+${finishes}`, runnableAfter]), ["Step", "Engine piece", "Cards finished", "Newly runnable so far"]),
  "",
  "## Custom resolvers by shape (first pass, by name)",
  "",
  table(Object.entries(shapes).sort((a, b) => b[1].length - a[1].length).map(([shape, list]) => [shape, list.length, list.reduce((sum, entry) => sum + entry.cards.length, 0)]), ["Shape", "Resolvers", "Card uses"]),
  "",
  "## Outside the authoring contract",
  "",
  Object.keys(extensions).length ? table(Object.entries(extensions).map(([name, ids]) => [`target \`${name}\``, [...new Set(ids)].join(", ")]), ["Item", "Cards"]) + "\n\nThese need the authors to ratify them (add them to the contract) or rewrite the cards." : "Nothing.",
  "",
].join("\n"));
console.log(summary);
