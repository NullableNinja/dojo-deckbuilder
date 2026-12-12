// The Story Mode data check (docs/story-mode-build-plan.md §3.3): every reference in content/story/story-mode.json
// resolves, the order matches the campaign briefs (the D-16 drift detector), and the writing budget holds.
// `storyModeProblems(data, context)` is pure and returns { errors, warnings, drafts }; `loadStoryModeContext()` reads
// the dossiers, case files, cards, events and briefs it checks against. scripts/story/check-story-mode.mjs prints the report
// (npm run story:check); tests/story/story-mode-data.test.mjs runs it on the shipped file and on broken copies.
// docs/story/* is read here and in tests only, never at runtime.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { validateEncounter } from "../../engine/bosses/boss-encounter.mjs";

const ACT_IDS = ["I", "II", "III", "IV", "V", "VI"];
const DIFFICULTIES = new Set(["student", "certified", "master"]);
const DELIVERIES = new Set(["night_book", "minutes", "transcript", "stage_direction", "spoken"]);
const COND_KEYS = new Set(["nodeWon", "nodeNotWon", "campaignComplete", "flag", "firstPageOfAct", "pageIs", "runFighterJunior", "all", "any"]);
const EFFECT_KEYS = new Set(["hp", "maxHp", "focus", "spare", "card", "equipment", "shred", "copy", "gamble", "move", "bout", "corkboard", "flag", "witnessGratitude", "deskItem", "loaner", "skip"]);
const DESK_EFFECT_KEYS = new Set(["maxHp", "focus", "equipment", "healAfterWin", "rerolls", "spare"]);
const ENCOUNTER_KINDS = new Set(["carbon-bout", "friendly-spar", "choice", "heal", "move", "loaner", "puzzle", "scene"]);
const CORK_KINDS = new Set(["clue", "torn-page", "letterhead", "key-object", "precedent", "ruling", "exhibit", "prop"]);
const PLACEMENT_TYPES = new Set(["prologue", "afterPage", "beforeNode", "afterNode", "duringNode", "actEnd"]);
const LIMITS = { box: 240, tease: 120, bridge: 240, specialBoxes: 4, flashbackBoxes: 7 };
/** The Profiles kept for the finale and post-credits (§5.5): they never appear on the board. */
const RESERVED_PROFILES = new Set(["DDB-BPR-CORE-005", "DDB-BPR-CORE-003", "DDB-BPR-CORE-006"]);
/** Speakers who never shout (BIBLE §2): the Temporary Auditor and Director Clipwell. */
const NEVER_SHOUT = new Set(["NPC-TEMP-AUDITOR", "STORY-CLIPWELL"]);
// The same list as scripts/story/story-campaigns.mjs (not exported there, and that file belongs to the campaign workflow).
const PROFANITY = /\b(damn|damned|hell|crap|ass|bastard|shit\w*|fuck\w*|bitch\w*)\b/i;
const SHOUTING = /\b[A-Z]{3,}\b/;

const read = (root, path) => JSON.parse(readFileSync(join(root, path), "utf8"));

/** Everything the check compares the data against, read from disk once. */
export function loadStoryModeContext(root = ".") {
  const dir = join(root, "app/data/living-dojo/fighters");
  const dossiers = readdirSync(dir).filter((name) => name.endsWith(".json")).map((name) => read(root, join("app/data/living-dojo/fighters", name)));
  const archive = read(root, "app/data/living-dojo/archive.json");
  // The fighters and canonical starters (the base catalog) over the cards the Second Printing deals (its Boss Profiles).
  const cards = [...read(root, "content/editions/second-printing/runtime.json").cards, ...read(root, "app/data/cards.json").cards];
  const definition = read(root, "app/data/game-definition.json");
  const bossMode = definition.modes.find((mode) => mode.boss?.stages);
  return {
    fighters: new Map(dossiers.map((d) => [d.id, { junior: Boolean(d.junior), nodes: (d.campaign?.nodes ?? []).slice().sort((a, b) => a.order - b.order).map((node) => ({ id: node.id, opponentId: node.opponentId })) }])),
    caseFiles: new Map(archive.caseFiles.map((file) => [file.id, new Set(file.evidenceNodes.map((entry) => entry.nodeId))])),
    speakers: new Set([...archive.supportingCast.map((entry) => entry.id), ...read(root, "content/story/speakers.json").speakers.map((entry) => entry.id)]),
    cards: new Map(cards.map((card) => [card.catalogId, card])),
    stages: new Map((bossMode?.boss.stages ?? []).map((stage) => [stage.id, stage.stageFit])),
    events: new Set(read(root, "docs/story/events.json").events.map((event) => event.id)),
    briefs: new Map(read(root, "docs/story/campaign-briefs.json").briefs.map((brief) => [brief.fighterId, brief.storyMode])),
    validateEncounter,
  };
}

/** Every Box in the data, with where it is. */
function boxesOf(data) {
  const out = [];
  const add = (where, list) => (Array.isArray(list) ? list : list ? [list] : []).forEach((box, index) => out.push({ where: `${where}[${index}]`, box }));
  for (const act of data.acts ?? []) add(`act ${act.id} opener`, act.opener);
  for (const card of data.encounters ?? []) add(`encounter ${card.id}`, card.text);
  for (const incident of data.incidents ?? []) add(`incident ${incident.id}`, typeof incident.text === "string" ? { text: incident.text } : incident.text);
  for (const event of data.specialEvents ?? []) add(`special ${event.id}`, event.boxes);
  for (const item of data.corkboard ?? []) add(`corkboard ${item.id}`, item.text);
  for (const campaign of data.campaigns ?? []) add(`campaign ${campaign.id} conditionalBridge`, campaign.conditionalBridge);
  (data.thursdayDinner ?? []).forEach((entry, index) => add(`thursdayDinner ${entry.act}#${index}`, entry.lines));
  const finale = data.finale ?? {};
  add("finale victory", finale.victory);
  add("finale postCredits", finale.postCredits);
  for (const claim of finale.claims ?? []) add(`finale ${claim.id} extraLine`, claim.extraLine);
  return out;
}

/** Every effects object in the data, with where it is. */
function effectsOf(data) {
  const out = [];
  for (const card of data.encounters ?? []) {
    if (card.effects) out.push({ where: `encounter ${card.id}`, effects: card.effects, card });
    if (card.win) out.push({ where: `encounter ${card.id} win`, effects: card.win, card });
    (card.choices ?? []).forEach((choice, index) => out.push({ where: `encounter ${card.id} choice ${index}`, effects: choice.effects, card }));
  }
  for (const incident of data.incidents ?? []) (incident.choices ?? []).forEach((choice, index) => out.push({ where: `incident ${incident.id} choice ${index}`, effects: choice.effects }));
  for (const event of data.specialEvents ?? []) (event.choice ?? []).forEach((choice, index) => out.push({ where: `special ${event.id} choice ${index}`, effects: choice.effects }));
  return out;
}

/** Every condition in the data, with where it is. */
function conditionsOf(data) {
  const out = [];
  const add = (where, cond) => { if (cond !== undefined) out.push({ where, cond }); };
  for (const { where, box } of boxesOf(data)) add(where, box.requires);
  for (const card of data.encounters ?? []) add(`encounter ${card.id}`, card.requires);
  for (const event of data.specialEvents ?? []) add(`special ${event.id} witnessOffer`, event.witnessOffer);
  (data.thursdayDinner ?? []).forEach((entry, index) => add(`thursdayDinner ${entry.act}#${index}`, entry.when));
  (data.auditor ?? []).forEach((entry, index) => add(`auditor ${entry.act}#${index}`, entry.when));
  (data.dummy ?? []).forEach((entry, index) => add(`dummy ${entry.act}#${index}`, entry.when));
  return out;
}

/** Every placement in the data, with the act it belongs to (when it has one). */
function placementsOf(data) {
  const out = [];
  for (const event of data.specialEvents ?? []) out.push({ where: `special ${event.id}`, placement: event.placement, act: event.act });
  for (const act of data.acts ?? []) {
    for (const elite of act.elites ?? []) out.push({ where: `act ${act.id} elite ${elite.bossProfileId}`, placement: elite.placement, act: act.id, page: elite.page });
    if (act.keyObject) out.push({ where: `act ${act.id} keyObject`, placement: act.keyObject.at, act: act.id, page: act.keyObject.campaign });
  }
  for (const item of data.corkboard ?? []) if (item.pinnedAt) out.push({ where: `corkboard ${item.id}`, placement: item.pinnedAt, act: item.act });
  for (const line of data.record ?? []) out.push({ where: `record line ${line.line}`, placement: line.added });
  return out;
}

const sentences = (text) => (String(text).match(/[.!?](?=\s|$)/g) ?? []).length;

/** Every problem with the Story Mode data. Errors fail the check; warnings print. Pure. */
export function storyModeProblems(data, context) {
  const errors = [];
  const warnings = [];
  const error = (rule, text) => errors.push(`[${rule}] ${text}`);
  const warn = (rule, text) => warnings.push(`[${rule}] ${text}`);
  const campaigns = data.campaigns ?? [];
  const byCampaign = new Map(campaigns.map((campaign) => [campaign.id, campaign]));
  const nodeCampaign = new Map(campaigns.flatMap((campaign) => (campaign.chapters ?? []).map((chapter) => [chapter.nodeId, campaign])));
  const realNode = (id) => [...context.fighters.values()].some((fighter) => fighter.nodes.some((node) => node.id === id));
  const corkIds = new Set((data.corkboard ?? []).map((item) => item.id));
  const deskIds = new Set((data.deskItems ?? []).map((item) => item.id));
  const flags = new Set((data.nightBook?.flags ?? []).map((flag) => flag?.id));
  const isFighter = (id) => context.cards.get(id)?.cardType === "Character";
  const actOfNode = (id) => nodeCampaign.get(id)?.act;

  // 1. The order: 41 campaigns, 24 key in key order, 17 side, full order 1-41, all equal to the briefs.
  if (campaigns.length !== 41) error("order", `expected 41 campaigns, found ${campaigns.length}`);
  campaigns.forEach((campaign, index) => { if (campaign.order !== index + 1) error("order", `${campaign.id}: order ${campaign.order} at position ${index + 1} (full order must run 1-41)`); });
  const key = campaigns.filter((campaign) => campaign.path === "key");
  const side = campaigns.filter((campaign) => campaign.path === "side");
  if (key.length !== 24) error("order", `expected 24 key testimonies, found ${key.length}`);
  if (side.length !== 17) error("order", `expected 17 side testimonies, found ${side.length}`);
  key.forEach((campaign, index) => { if (campaign.keyOrder !== index + 1) error("order", `${campaign.id}: keyOrder ${campaign.keyOrder}, expected ${index + 1}`); });
  for (const campaign of side) if (campaign.keyOrder !== undefined) error("order", `${campaign.id}: a side testimony has no keyOrder`);
  for (const campaign of campaigns) {
    if (!ACT_IDS.includes(campaign.act)) error("order", `${campaign.id}: unknown act ${campaign.act}`);
    const brief = context.briefs.get(campaign.id);
    if (!brief) { error("order", `${campaign.id}: no campaign brief`); continue; }
    for (const field of ["act", "order", "path", "keyOrder"]) if ((brief[field] ?? undefined) !== (campaign[field] ?? undefined)) error("order", `${campaign.id}: ${field} is ${campaign[field]}, the brief says ${brief[field]}`);
  }
  for (const act of ACT_IDS) {
    const orders = campaigns.filter((campaign) => campaign.act === act).map((campaign) => campaign.order);
    if (orders.length && orders.some((order, index) => index && order !== orders[index - 1] + 1)) error("order", `act ${act}: its campaigns are not consecutive in full order`);
  }

  // 2. Every campaign is a Character with a dossier, and its chapters are the dossier's.
  for (const campaign of campaigns) {
    if (!isFighter(campaign.id)) error("campaigns", `${campaign.id}: not a Character card`);
    const fighter = context.fighters.get(campaign.id);
    if (!fighter) { error("campaigns", `${campaign.id}: no dossier`); continue; }
    const mine = (campaign.chapters ?? []).map((chapter) => `${chapter.nodeId}>${chapter.opponentId}`).join(",");
    const theirs = fighter.nodes.map((node) => `${node.id}>${node.opponentId}`).join(",");
    if (mine !== theirs) error("campaigns", `${campaign.id}: chapters ${mine} differ from the dossier's ${theirs}`);
    if (!campaign.title || !campaign.pageStyle) error("campaigns", `${campaign.id}: title and pageStyle are required`);
  }

  // 3. Every node and campaign reference is real, and placed beats sit in their own act.
  const nodeRefs = [];
  for (const card of data.encounters ?? []) for (const field of ["availableAfter", "availableBefore"]) if (card[field]) nodeRefs.push([`encounter ${card.id} ${field}`, card[field]]);
  for (const item of data.corkboard ?? []) if (item.availableAfter) nodeRefs.push([`corkboard ${item.id} availableAfter`, item.availableAfter]);
  for (const item of data.deskItems ?? []) nodeRefs.push([`deskItem ${item.id} availableAfter`, item.availableAfter]);
  for (const incident of data.incidents ?? []) if (incident.availableAfter) nodeRefs.push([`incident ${incident.id} availableAfter`, incident.availableAfter]);
  for (const campaign of campaigns) for (const clue of campaign.clues ?? []) nodeRefs.push([`campaign ${campaign.id} clue`, clue.nodeId]);
  for (const { where, placement } of placementsOf(data)) if (placement?.node) nodeRefs.push([where, placement.node]);
  const walkCond = (where, cond) => {
    if (!cond || typeof cond !== "object") { error("conditions", `${where}: not a condition`); return; }
    const keys = Object.keys(cond);
    for (const field of keys) if (!COND_KEYS.has(field)) error("conditions", `${where}: unknown condition "${field}"`);
    if (cond.nodeWon) nodeRefs.push([where, cond.nodeWon]);
    if (cond.nodeNotWon) nodeRefs.push([where, cond.nodeNotWon]);
    if (cond.campaignComplete && !byCampaign.has(cond.campaignComplete)) error("references", `${where}: ${cond.campaignComplete} is not a Story Mode campaign`);
    if (cond.pageIs && !byCampaign.has(cond.pageIs)) error("references", `${where}: ${cond.pageIs} is not a Story Mode campaign`);
    if (cond.flag && !flags.has(cond.flag)) error("references", `${where}: unknown Night Book flag ${cond.flag}`);
    if ("firstPageOfAct" in cond && cond.firstPageOfAct !== true) error("conditions", `${where}: firstPageOfAct must be true`);
    if ("runFighterJunior" in cond && typeof cond.runFighterJunior !== "boolean") error("conditions", `${where}: runFighterJunior must be true or false`);
    for (const group of ["all", "any"]) if (group in cond) { if (!Array.isArray(cond[group])) error("conditions", `${where}: ${group} must be a list`); else cond[group].forEach((inner, index) => walkCond(`${where}.${group}[${index}]`, inner)); }
  };
  for (const { where, cond } of conditionsOf(data)) walkCond(where, cond);
  for (const [where, node] of nodeRefs) if (!realNode(node)) error("references", `${where}: ${node} is not a campaign chapter`);
  for (const { where, placement, act, page } of placementsOf(data)) {
    if (!placement || !PLACEMENT_TYPES.has(placement.type)) { error("references", `${where}: unknown placement ${JSON.stringify(placement)}`); continue; }
    if (placement.type === "afterPage") {
      const campaign = byCampaign.get(placement.campaign);
      if (!campaign) error("references", `${where}: ${placement.campaign} is not a Story Mode campaign`);
      else if (act && campaign.act !== act) error("references", `${where}: ${placement.campaign} is in act ${campaign.act}, not ${act}`);
    }
    if (placement.node && act && actOfNode(placement.node) && actOfNode(placement.node) !== act) error("references", `${where}: ${placement.node} is in act ${actOfNode(placement.node)}, not ${act}`);
    if (placement.type === "actEnd" && !ACT_IDS.includes(placement.act)) error("references", `${where}: unknown act ${placement.act}`);
    if (placement.type === "duringNode" && placement.when !== "afterWin") error("references", `${where}: duringNode needs when "afterWin"`);
    if (page) {
      if (byCampaign.get(page)?.act !== act) error("references", `${where}: page ${page} is not a campaign of act ${act}`);
      if (placement.node && nodeCampaign.get(placement.node)?.id !== page) error("references", `${where}: ${placement.node} is not on ${page}'s page`);
      if (placement.campaign && placement.campaign !== page) error("references", `${where}: placed on ${placement.campaign}, not its page ${page}`);
    }
  }
  for (const card of data.encounters ?? []) if (card.excludedOnPage && !byCampaign.has(card.excludedOnPage)) error("references", `encounter ${card.id}: excludedOnPage ${card.excludedOnPage} is not a Story Mode campaign`);
  for (const ruling of data.rulings ?? []) for (const entry of ruling.annex ?? []) if (byCampaign.get(entry.campaign)?.path !== "side") error("references", `ruling ${ruling.n} annex: ${entry.campaign} is not a side testimony`);

  // 4. Every event id is in the register.
  const eventRefs = [
    ...(data.encounters ?? []).map((card) => [`encounter ${card.id}`, card.eventId]),
    ...(data.incidents ?? []).map((incident) => [`incident ${incident.id}`, incident.eventId]),
    ...(data.deskItems ?? []).map((item) => [`deskItem ${item.id}`, item.eventId]),
    ...(data.specialEvents ?? []).flatMap((event) => (event.eventIds ?? []).map((id) => [`special ${event.id}`, id])),
    ...(data.acts ?? []).flatMap((act) => (act.elites ?? []).map((elite) => [`act ${act.id} elite`, elite.eventId])),
    ["finale boss", data.finale?.boss?.eventId],
  ];
  for (const [where, id] of eventRefs) if (!context.events.has(id)) error("events", `${where}: ${id} is not in docs/story/events.json`);
  for (const event of data.specialEvents ?? []) if (!event.eventIds?.length) error("events", `special ${event.id}: needs at least one event`);

  // 5. Every clue is a case file's evidence node.
  for (const campaign of campaigns) for (const clue of campaign.clues ?? []) {
    const nodes = context.caseFiles.get(clue.caseFileId);
    if (!nodes) error("clues", `${campaign.id}: no case file ${clue.caseFileId}`);
    else if (!nodes.has(clue.nodeId)) error("clues", `${campaign.id}: ${clue.caseFileId} does not list ${clue.nodeId} as evidence`);
    if (nodeCampaign.get(clue.nodeId)?.id !== campaign.id) error("clues", `${campaign.id}: clue node ${clue.nodeId} is not one of its chapters`);
  }

  // 6. Carbons: named ones are excluded on their own page, never juniors, the junior list is the dossiers'.
  const neverFighters = new Set(data.carbons?.neverFighters ?? []);
  const juniors = [...context.fighters].filter(([, fighter]) => fighter.junior).map(([id]) => id).sort();
  if ([...neverFighters].sort().join() !== juniors.join()) error("carbons", `neverFighters ${[...neverFighters].join(", ")} must equal the junior dossiers ${juniors.join(", ")}`);
  for (const id of Object.keys(data.carbons?.presentation ?? {})) if (!isFighter(id)) error("carbons", `presentation: ${id} is not a Character`);
  if (typeof data.carbons?.invoiceLine !== "string" || !data.carbons.invoiceLine.trim()) error("carbons", "invoiceLine: a Carbon's only words (its invoice) must be written");
  const carbonRefs = (card) => [card.carbonOf, ...(card.choices ?? []).map((choice) => choice.effects?.bout?.carbonOf)].filter((id) => id !== undefined);
  for (const card of data.encounters ?? []) {
    for (const carbonOf of carbonRefs(card)) {
      if (carbonOf === "random-eligible" || carbonOf === "run-fighter") continue;
      if (!isFighter(carbonOf)) error("carbons", `encounter ${card.id}: carbonOf ${carbonOf} is not a Character`);
      if (card.excludedOnPage !== carbonOf) error("carbons", `encounter ${card.id}: a Carbon of ${carbonOf} needs excludedOnPage ${carbonOf}`);
      if (neverFighters.has(carbonOf)) error("carbons", `encounter ${card.id}: ${carbonOf} is a junior and never a Carbon`);
    }
    if (carbonRefs(card).includes("run-fighter") && card.requires?.runFighterJunior !== false) error("carbons", `encounter ${card.id}: a Carbon of the run fighter requires { runFighterJunior: false }`);
    if (card.kind === "carbon-bout" && !card.carbonOf) error("carbons", `encounter ${card.id}: a Carbon bout names carbonOf`);
    if (!ENCOUNTER_KINDS.has(card.kind)) error("effects", `encounter ${card.id}: unknown kind ${card.kind}`);
    if (["choice", "puzzle"].includes(card.kind) && !card.choices?.length) error("effects", `encounter ${card.id}: a ${card.kind} needs choices`);
    if (!ACT_IDS.includes(card.act)) error("references", `encounter ${card.id}: unknown act ${card.act}`);
  }

  // 7. Bosses: real Profiles on a stage they fit; the reserved three only in the finale; every encounter runs.
  const bossRefs = [
    ...(data.acts ?? []).flatMap((act) => (act.elites ?? []).map((elite) => ({ where: `act ${act.id} elite`, ...elite, board: true }))),
    { where: "finale boss", ...(data.finale?.boss ?? {}), board: false },
  ];
  for (const ref of bossRefs) {
    const card = context.cards.get(ref.bossProfileId);
    if (card?.subtype !== "Boss Profile") { error("bosses", `${ref.where}: ${ref.bossProfileId} is not a Boss Profile`); continue; }
    const fit = context.stages.get(ref.stage);
    if (!fit) error("bosses", `${ref.where}: unknown stage ${ref.stage}`);
    else if (!new RegExp(`Stage Fit:[^.]*\\b${fit}\\b`, "i").test(card.rulesText ?? "")) error("bosses", `${ref.where}: ${ref.bossProfileId} does not fit ${fit}`);
    if (ref.board && RESERVED_PROFILES.has(ref.bossProfileId)) error("bosses", `${ref.where}: ${ref.bossProfileId} is kept for the finale and post-credits`);
    const problems = context.validateEncounter(ref.encounter, context.cards);
    for (const problem of problems) error("bosses", `${ref.where}: ${problem}`);
  }
  for (const id of data.finale?.cameos ?? []) if (!RESERVED_PROFILES.has(id)) error("bosses", `finale cameo ${id} is not one of the reserved Profiles`);
  for (const act of data.acts ?? []) if (!(act.elites?.length >= 1 && act.elites.length <= 2)) error("bosses", `act ${act.id}: one or two act elites`);
  // The board's bouts and the chapters each play on the act's terms: a known difficulty and a positive opponent HP.
  for (const act of data.acts ?? []) {
    for (const field of ["bouts", "chapters"]) {
      const terms = act[field];
      if (!DIFFICULTIES.has(terms?.difficulty) || !(Number.isInteger(terms?.opponentHp) && terms.opponentHp > 0)) error("bosses", `act ${act.id}: ${field} needs a difficulty (${[...DIFFICULTIES].join(", ")}) and a positive whole opponentHp`);
    }
  }

  // 8. The writing budget (§8.1), and well-formed boxes.
  const allBoxes = boxesOf(data);
  for (const { where, box } of allBoxes) {
    if (!box || typeof box.text !== "string" || (!box.text && !box.draft)) { error("budget", `${where}: a box needs text`); continue; }
    if (box.text.length > LIMITS.box) error("budget", `${where}: ${box.text.length} characters (at most ${LIMITS.box})`);
    if (box.delivery !== undefined && !DELIVERIES.has(box.delivery)) error("budget", `${where}: unknown delivery ${box.delivery}`);
    if (box.delivery === "spoken" && !box.speakerId) error("budget", `${where}: a spoken box names its speaker`);
    if (box.speakerId && !isFighter(box.speakerId) && !context.speakers.has(box.speakerId)) error("references", `${where}: unknown speaker ${box.speakerId}`);
  }
  for (const campaign of campaigns) {
    if (typeof campaign.tease !== "string" || !campaign.tease || campaign.tease.length > LIMITS.tease) error("budget", `${campaign.id}: tease must be 1-${LIMITS.tease} characters`);
    if (typeof campaign.bridge !== "string" || !campaign.bridge || campaign.bridge.length > LIMITS.bridge) error("budget", `${campaign.id}: bridge must be one box of 1-${LIMITS.bridge} characters`);
  }
  for (const act of data.acts ?? []) if (!act.opener || Array.isArray(act.opener)) error("budget", `act ${act.id}: the opener is exactly one box`);
  const raised = (data.specialEvents ?? []).filter((event) => event.maxBoxes !== undefined);
  if (raised.length > 1) error("budget", `only one special event (the Night Book flashback) may raise maxBoxes; found ${raised.map((event) => event.id).join(", ")}`);
  for (const event of data.specialEvents ?? []) {
    const cap = event.maxBoxes ?? LIMITS.specialBoxes;
    if (cap > LIMITS.flashbackBoxes) error("budget", `special ${event.id}: maxBoxes at most ${LIMITS.flashbackBoxes}`);
    if (!event.boxes?.length || event.boxes.length > cap) error("budget", `special ${event.id}: ${event.boxes?.length ?? 0} boxes (1-${cap})`);
    if (event.act !== "prologue" && !ACT_IDS.includes(event.act)) error("references", `special ${event.id}: unknown act ${event.act}`);
  }
  // The victory scene is a special event: its boxes and the signature the page adds as its last box, four at most.
  const victory = (data.finale?.victory ?? []).length + (data.finale?.signature ? 1 : 0);
  if (victory > LIMITS.specialBoxes) error("budget", `finale victory: ${victory} boxes with the signature (at most ${LIMITS.specialBoxes})`);
  for (const ruling of data.rulings ?? []) for (const finding of ruling.findings ?? []) if (sentences(finding) !== 1) error("budget", `ruling ${ruling.n}: one sentence per finding ("${finding}")`);
  for (const entry of [...(data.auditor ?? []), ...(data.dummy ?? [])]) if (String(entry.line ?? "").length > LIMITS.box) error("budget", `${entry.act}: a space line is at most ${LIMITS.box} characters`);

  // 9. Effects use the Story Mode vocabulary, and every Corkboard and Desk Item reference resolves.
  const checkEffects = (where, effects, card) => {
    if (!effects || typeof effects !== "object") { error("effects", `${where}: effects must be an object`); return; }
    for (const field of Object.keys(effects)) if (!EFFECT_KEYS.has(field)) error("effects", `${where}: unknown effect "${field}"`);
    for (const field of ["hp", "maxHp", "focus", "spare", "move"]) if (field in effects && !Number.isInteger(effects[field])) error("effects", `${where}: ${field} must be a whole number`);
    const fixed = { card: "market", equipment: "random", shred: "starter", copy: "added", loaner: "market", skip: true };
    for (const [field, value] of Object.entries(fixed)) if (field in effects && effects[field] !== value) error("effects", `${where}: ${field} must be ${JSON.stringify(value)}`);
    if ("corkboard" in effects && !corkIds.has(effects.corkboard)) error("effects", `${where}: no Corkboard item ${effects.corkboard}`);
    if ("deskItem" in effects && effects.deskItem !== "random" && !deskIds.has(effects.deskItem)) error("effects", `${where}: no Desk Item ${effects.deskItem}`);
    if ("flag" in effects && !flags.has(effects.flag)) error("effects", `${where}: unknown Night Book flag ${effects.flag}`);
    if ("witnessGratitude" in effects && effects.witnessGratitude !== "page" && !isFighter(effects.witnessGratitude)) error("effects", `${where}: witnessGratitude names a fighter or "page"`);
    if ("bout" in effects && effects.bout !== "friendly" && !(effects.bout && typeof effects.bout === "object" && typeof effects.bout.carbonOf === "string")) error("effects", `${where}: bout is "friendly" or { carbonOf }`);
    if ("gamble" in effects) {
      const gamble = effects.gamble;
      if (!(gamble && gamble.chance > 0 && gamble.chance < 1)) error("effects", `${where}: a gamble's chance is between 0 and 1`);
      else { checkEffects(`${where} gamble win`, gamble.win, card); checkEffects(`${where} gamble lose`, gamble.lose, card); }
    }
  };
  for (const { where, effects, card } of effectsOf(data)) checkEffects(where, effects, card);
  for (const event of data.specialEvents ?? []) for (const id of event.awards?.corkboard ?? []) if (!corkIds.has(id)) error("effects", `special ${event.id}: no Corkboard item ${id}`);
  for (const act of data.acts ?? []) if (!corkIds.has(act.keyObject?.corkId)) error("effects", `act ${act.id}: key object ${act.keyObject?.corkId} is not on the Corkboard`);
  for (const item of data.corkboard ?? []) {
    if (!CORK_KINDS.has(item.kind)) error("effects", `corkboard ${item.id}: unknown kind ${item.kind}`);
    if (item.act !== undefined && !ACT_IDS.includes(item.act)) error("references", `corkboard ${item.id}: unknown act ${item.act}`);
  }
  // A reward a card can give must already be learnable whenever the card can be drawn: its availableAfter is the
  // reward's, or a later chapter in full order (else the player wins and the pin is silently dropped).
  const nodeRank = (id) => { const campaign = nodeCampaign.get(id); return campaign ? campaign.order * 10 + campaign.chapters.findIndex((chapter) => chapter.nodeId === id) : -1; };
  const rewardCards = [...(data.encounters ?? []).map((card) => ({ where: `encounter ${card.id}`, card })), ...(data.incidents ?? []).map((card) => ({ where: `incident ${card.id}`, card }))];
  for (const { where, card } of rewardCards) {
    const rewards = [card.effects, card.win, ...(card.choices ?? []).map((choice) => choice.effects)].map((effects) => effects?.corkboard).filter(Boolean);
    for (const id of rewards) {
      const needs = (data.corkboard ?? []).find((item) => item.id === id)?.availableAfter;
      if (needs && !(card.availableAfter && nodeRank(card.availableAfter) >= nodeRank(needs))) error("effects", `${where}: its reward ${id} is learned only after ${needs}; give the card availableAfter ${needs} or later`);
    }
  }
  for (const item of data.deskItems ?? []) {
    if (item.flag !== undefined && !flags.has(item.flag)) error("effects", `deskItem ${item.id}: unknown Night Book flag ${item.flag}`);
    const fields = Object.keys(item.effect ?? {});
    if (!fields.length) error("effects", `deskItem ${item.id}: needs an effect`);
    for (const field of fields) if (!DESK_EFFECT_KEYS.has(field)) error("effects", `deskItem ${item.id}: unknown effect "${field}"`);
    const equipment = item.effect?.equipment;
    if (equipment !== undefined && equipment !== "random" && !["Weapon", "Gear", "Defense Equipment"].includes(context.cards.get(equipment)?.subtype)) error("effects", `deskItem ${item.id}: ${equipment} is not Equipment`);
  }

  // 10. The record, the rulings and the finale's exhibits agree.
  const record = data.record ?? [];
  const rulings = data.rulings ?? [];
  if (record.map((line) => line.line).join() !== "1,2,3,4,5,6") error("record", "six record lines, numbered 1-6");
  if (rulings.map((ruling) => ruling.n).join() !== "1,2,3,4,5,6") error("record", "six Interim Rulings, numbered 1-6");
  for (const line of record) {
    const ruling = rulings.find((entry) => entry.n === line.struckBy);
    if (!ruling || ruling.struckLine !== line.line) error("record", `record line ${line.line}: struck by ruling ${line.struckBy}, which strikes line ${ruling?.struckLine}`);
  }
  for (const act of data.acts ?? []) if (!rulings.some((ruling) => ruling.n === act.ruling)) error("record", `act ${act.id}: no ruling ${act.ruling}`);
  const exhibits = new Map((data.corkboard ?? []).filter((item) => item.kind === "exhibit").map((item) => [item.exhibit, item]));
  const claims = data.finale?.claims ?? [];
  if (claims.length !== 5) error("record", `the finale has five claims, found ${claims.length}`);
  if (new Set(claims.map((claim) => claim.exhibit)).size !== claims.length) error("record", "each claim needs a different exhibit");
  for (const claim of claims) if (!exhibits.has(claim.exhibit)) error("record", `claim ${claim.id}: exhibit ${claim.exhibit} is not on the Corkboard`);
  for (const n of [1, 2, 3, 4, 5]) if (!exhibits.has(n)) error("record", `exhibit ${n} is missing from the Corkboard`);
  const speaker = data.finale?.speakerId;
  if (!speaker || (!isFighter(speaker) && !context.speakers.has(speaker))) error("references", `finale speakerId: unknown speaker ${speaker}`);
  if (data.finale?.wrongLine && !corkIds.has(data.finale.wrongLine.corkId)) error("record", `finale wrongLine: no Corkboard item ${data.finale.wrongLine.corkId}`);
  // The hearing: called by its act's end (whose ruling it files), after a special event of that act; the full ruling whole.
  const finaleAct = (data.acts ?? []).find((act) => act.id === data.finale?.act);
  if (!finaleAct) error("record", `finale act ${data.finale?.act}: not an act`);
  else if (finaleAct.ruling !== data.finale?.ruling) error("record", `finale ruling ${data.finale?.ruling}: act ${finaleAct.id} files ruling ${finaleAct.ruling}`);
  const opensAfter = (data.specialEvents ?? []).find((event) => event.id === data.finale?.opensAfter);
  if (!opensAfter || opensAfter.act !== data.finale?.act) error("record", `finale opensAfter ${data.finale?.opensAfter}: not a special event of act ${data.finale?.act}`);
  if (rulings.find((ruling) => ruling.n === data.finale?.ruling)?.struckLine !== data.finale?.contest?.recordLine) error("record", `the finale's ruling must strike the contested record line ${data.finale?.contest?.recordLine}`);
  const full = data.finale?.fullRuling ?? {};
  if (!full.title || full.findings?.length !== 6 || full.exhibits?.length !== 5 || !full.admission?.length || !full.orders) error("record", "the finale's fullRuling needs a title, five exhibits, the admission, six findings and the orders");
  if (data.finale?.boss && !["rival", "mini-boss", "final-boss"].includes(data.finale.boss.stage)) error("bosses", `finale boss: unknown stage ${data.finale.boss.stage}`);

  // The Night Book's flags: each named once and given its words; the tallied flag and every callback name one of them.
  const flagList = data.nightBook?.flags ?? [];
  for (const flag of flagList) if (typeof flag?.id !== "string" || !flag.id || typeof flag.label !== "string" || !flag.label.trim()) error("references", `nightBook flag ${JSON.stringify(flag)}: needs an id and a label`);
  if (flags.size !== flagList.length) error("references", "nightBook flags: each id once");
  if (!flags.has(data.nightBook?.tallyFlag)) error("references", `nightBook tallyFlag ${data.nightBook?.tallyFlag}: not a Night Book flag`);
  for (const entry of data.nightBook?.callbacks ?? []) if (!flags.has(entry.flag)) error("references", `callback ${entry.flag}: not a Night Book flag`);

  // 11. Coverage: one opener per act; Thursday Dinner for every act and the coda; the Auditor for every act and the finale.
  const actList = (data.acts ?? []).map((act) => act.id);
  if (actList.join() !== ACT_IDS.join()) error("coverage", `acts must be ${ACT_IDS.join(", ")} in order`);
  for (const act of [...ACT_IDS, "coda"]) if (!(data.thursdayDinner ?? []).some((entry) => entry.act === act)) error("coverage", `Thursday Dinner has no exchange for ${act}`);
  for (const act of [...ACT_IDS, "finale"]) if (!(data.auditor ?? []).some((entry) => entry.act === act)) error("coverage", `the Auditor has no line for ${act}`);
  for (const act of ACT_IDS) if (!(data.encounters ?? []).some((card) => card.act === act)) error("coverage", `act ${act} has no encounter deck`);

  // 12. Tone: the Auditor and Clipwell never shout; nobody swears.
  const spokenByQuiet = [
    ...allBoxes.filter(({ box }) => NEVER_SHOUT.has(box.speakerId) || box.delivery === "transcript").map(({ where, box }) => [where, box.text]),
    ...(data.auditor ?? []).map((entry) => [`auditor ${entry.act}`, entry.line]),
    ...claims.map((claim) => [`claim ${claim.id}`, claim.claim]),
    ["finale contest", data.finale?.contest?.line ?? ""],
  ];
  for (const [where, text] of spokenByQuiet) if (SHOUTING.test(text)) error("tone", `${where}: the Auditor and Clipwell never shout ("${text.match(SHOUTING)[0]}")`);
  const allText = [
    ...allBoxes.map(({ where, box }) => [where, box.text]),
    ...campaigns.flatMap((campaign) => [[`${campaign.id} tease`, campaign.tease], [`${campaign.id} bridge`, campaign.bridge]]),
    ...(data.auditor ?? []).map((entry) => [`auditor ${entry.act}`, entry.line]),
    ...(data.dummy ?? []).map((entry) => [`dummy ${entry.act}`, entry.line]),
    ...(data.nightBook?.callbacks ?? []).map((entry) => [`callback ${entry.flag}`, entry.line]),
    ...rulings.flatMap((ruling) => [...ruling.findings, ...ruling.annex.map((entry) => entry.precedent)].map((text) => [`ruling ${ruling.n}`, text])),
    ...["exhibits", "findings", "admission"].flatMap((part) => (data.finale?.fullRuling?.[part] ?? []).map((text) => [`fullRuling ${part}`, text])),
    ["fullRuling orders", data.finale?.fullRuling?.orders ?? ""],
  ];
  for (const [where, text] of allText) if (PROFANITY.test(String(text ?? ""))) error("tone", `${where}: profanity ("${String(text).match(PROFANITY)[0]}")`);

  // Warnings: writing still to do, thin pools, placements to confirm.
  const drafts = {
    boxes: allBoxes.filter(({ box }) => box?.draft).length,
    encounters: (data.encounters ?? []).filter((card) => card.draft).length,
    corkboard: (data.corkboard ?? []).filter((item) => item.draft).length,
    deskItems: (data.deskItems ?? []).filter((item) => item.draft).length,
    incidents: (data.incidents ?? []).filter((item) => item.draft).length,
    dummyLines: (data.dummy ?? []).filter((entry) => entry.draft).length,
    callbacks: (data.nightBook?.callbacks ?? []).filter((entry) => entry.draft).length,
    finale: [data.finale?.dryLine, ...(data.finale?.coda ?? [])].filter((entry) => entry?.draft).length,
  };
  for (const [kind, count] of Object.entries(drafts)) if (count) warn("draft", `${count} draft ${kind} (not dealt until written)`);
  for (const act of ACT_IDS) {
    const incidents = (data.encounters ?? []).filter((card) => card.act === act && ["choice", "puzzle"].includes(card.kind) && !card.draft).length + (data.incidents ?? []).filter((item) => item.act === act && !item.draft).length;
    if (incidents < 3) warn("incidents", `act ${act}: ${incidents} dealable Office Incident${incidents === 1 ? "" : "s"} (three or more wanted)`);
    const torn = (data.corkboard ?? []).filter((item) => item.kind === "torn-page" && item.act === act && !item.draft).length;
    if (torn < 2) warn("torn-pages", `act ${act}: ${torn} dealable Torn Page${torn === 1 ? "" : "s"} (two or more wanted)`);
  }
  for (const act of data.acts ?? []) if (act.keyObject && !act.keyObject.confirmed) warn("key-objects", `act ${act.id}: key object ${act.keyObject.corkId} placed ${act.keyObject.at.type} ${act.keyObject.at.campaign ?? act.keyObject.at.node}; confirm against the rewritten chapter scripts`);
  return { errors, warnings, drafts };
}
