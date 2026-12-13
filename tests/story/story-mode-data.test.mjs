// Story Mode's data (content/story/story-mode.json) against its check (scripts/story/story-mode-check.mjs): the shipped
// file has no errors, and each rule catches its own kind of break in a copy of the data.
import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { loadPackage } from "../../scripts/lib/story-package-fs.mjs";
import { loadStoryModeContext, storyModeProblems } from "../../scripts/story/story-mode-check.mjs";
import { ACTS, CAMPAIGNS, STORY, campaignOrder, conditionMet, pathCampaigns } from "../../app/story/classic-story-data.ts";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const DATA = JSON.parse(readFileSync(new URL("../../content/story/story-mode.json", import.meta.url), "utf8"));
const CONTEXT = loadStoryModeContext(ROOT);
const broken = (change) => { const copy = structuredClone(DATA); change(copy); return storyModeProblems(copy, CONTEXT).errors; };
const expectError = (rule, change, pattern) => {
  const errors = broken(change);
  assert.ok(errors.some((line) => line.startsWith(`[${rule}]`) && pattern.test(line)), `expected a [${rule}] error matching ${pattern}; got:\n${errors.join("\n")}`);
};
const encounter = (data, id) => data.encounters.find((card) => card.id === id);
const special = (data, id) => data.specialEvents.find((event) => event.id === id);

test("the shipped Story Mode data has no errors", () => {
  const { errors, warnings, drafts } = storyModeProblems(DATA, CONTEXT);
  assert.deepEqual(errors, []);
  assert.ok(warnings.every((line) => /^\[(draft|incidents|torn-pages|key-objects)\]/.test(line)), warnings.join("\n"));
  assert.equal(typeof drafts.corkboard, "number");
});

test("campaign artwork exactly matches the Classic chapters and declared Story title cards", () => {
  const directory = fileURLToPath(new URL("../../app/assets/story/campaigns/", import.meta.url));
  const classic = DATA.campaigns.flatMap((campaign) => campaign.chapters.map(({ nodeId }) => `${nodeId.slice(0, 3)}/${nodeId}.webp`));
  const campaignPrefix = "campaigns/";
  const titleCards = loadPackage("act-one-invoices", ROOT).chapters
    .map(({ chapter }) => chapter.titleCard)
    .filter((titleCard) => titleCard?.startsWith(campaignPrefix))
    .map((titleCard) => `${titleCard.slice(campaignPrefix.length)}.webp`);
  const expected = [...new Set([...classic, ...titleCards])];
  const artwork = readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".webp"))
    .map((entry) => relative(directory, join(entry.parentPath, entry.name)).split(sep).join("/"));
  assert.deepEqual(artwork.sort(), expected.sort());
});

test("the typed view: 24 key testimonies and 41 in full order, grouped by act, six acts", () => {
  assert.equal(pathCampaigns("key").length, 24);
  assert.equal(pathCampaigns("full").length, 41);
  assert.deepEqual(ACTS.map((act) => act.id), ["I", "II", "III", "IV", "V", "VI"]);
  assert.deepEqual(campaignOrder("key").map((group) => group.campaigns.length), [4, 4, 4, 2, 6, 4]);
  assert.deepEqual(campaignOrder("full").map((group) => group.campaigns.length), [5, 9, 8, 6, 8, 5]);
  assert.equal(campaignOrder("key")[0].campaigns[0], CAMPAIGNS[0].id);
  assert.equal(STORY.claimsCleared.start, 2113);
});

test("conditions are data: all, any, flags, pages and nodes", () => {
  const facts = { won: (node) => node === "001-chapter-1", complete: () => false, flags: ["outtake"], page: "DDB-CHR-CORE-001", firstPageOfAct: true, runFighterJunior: false };
  assert.ok(conditionMet(undefined, facts));
  assert.ok(conditionMet({ all: [] }, facts));
  assert.ok(conditionMet({ all: [{ nodeWon: "001-chapter-1" }, { nodeNotWon: "001-chapter-2" }, { flag: "outtake" }, { pageIs: "DDB-CHR-CORE-001" }] }, facts));
  assert.ok(conditionMet({ any: [{ nodeWon: "nope" }, { firstPageOfAct: true }] }, facts));
  assert.equal(conditionMet({ campaignComplete: "DDB-CHR-CORE-001" }, facts), false);
  assert.equal(conditionMet({ runFighterJunior: false }, { ...facts, runFighterJunior: true }), false);
  assert.equal(conditionMet({ unknown: true }, facts), false, "an unknown condition never holds");
});

test("rule 1, the order: counts, key order and the briefs (the D-16 drift detector)", () => {
  expectError("order", (data) => { data.campaigns.pop(); }, /expected 41 campaigns/);
  expectError("order", (data) => { data.campaigns[0].keyOrder = 2; }, /keyOrder 2, expected 1/);
  expectError("order", (data) => { data.campaigns[1].path = "key"; }, /expected 24 key testimonies|the brief says side/);
  expectError("order", (data) => { data.campaigns[2].act = "II"; }, /act is II, the brief says I/);
});

test("rule 2, campaigns: chapters must be the dossier's", () => {
  expectError("campaigns", (data) => { data.campaigns[0].chapters[0].opponentId = "DDB-CHR-CORE-002"; }, /differ from the dossier/);
});

test("rule 3, references: real nodes, campaigns in their act, placed beats on their own page", () => {
  expectError("references", (data) => { encounter(data, "enc-rescue-invoice").availableAfter = "001-chapter-9"; }, /001-chapter-9 is not a campaign chapter/);
  expectError("references", (data) => { special(data, "se-memo-from-upstairs").placement.campaign = "DDB-CHR-CORE-040"; }, /is in act II, not I/);
  expectError("references", (data) => { data.acts[0].elites[0].placement.node = "001-chapter-3"; }, /not on DDB-CHR-CORE-006's page/);
  expectError("conditions", (data) => { data.thursdayDinner[1].when = { nodeLost: "026-chapter-3" }; }, /unknown condition "nodeLost"/);
});

test("rule 4, events: every event id is in the register", () => {
  expectError("events", (data) => { encounter(data, "enc-free-lunch").eventId = "EVT-99"; }, /EVT-99 is not in docs\/story\/events.json/);
});

test("rule 5, clues: a clue is a case file's evidence node", () => {
  expectError("clues", (data) => { data.campaigns[0].clues[0].caseFileId = "case-night-shift"; }, /does not list 001-chapter-1/);
});

test("rule 6, Carbons: excluded on their own page, never juniors, Duplicate You needs a grown-up run fighter", () => {
  expectError("carbons", (data) => { delete encounter(data, "enc-twelve-minute-renewal").excludedOnPage; }, /needs excludedOnPage DDB-CHR-CORE-006/);
  expectError("carbons", (data) => { const card = encounter(data, "enc-lights-out"); card.carbonOf = "DDB-CHR-CORE-018"; card.excludedOnPage = "DDB-CHR-CORE-018"; }, /junior and never a Carbon/);
  expectError("carbons", (data) => { data.carbons.neverFighters = []; }, /must equal the junior dossiers/);
  expectError("carbons", (data) => { delete encounter(data, "enc-duplicate-you").requires; }, /runFighterJunior: false/);
});

test("rule 7, bosses: Stage Fit, reserved Profiles, encounters that run", () => {
  expectError("bosses", (data) => { data.acts[0].elites[0].stage = "final-boss"; }, /does not fit Final Boss/);
  expectError("bosses", (data) => { data.acts[1].elites[0].bossProfileId = "DDB-BPR-CORE-005"; data.acts[1].elites[0].stage = "mini-boss"; }, /kept for the finale/);
  expectError("bosses", (data) => { data.acts[2].elites[0].encounter.phases[0].intents = []; }, /at least one intent/);
  expectError("bosses", (data) => { delete data.acts[0].chapters; }, /act I: chapters needs a difficulty/);
  expectError("bosses", (data) => { data.acts[1].bouts.difficulty = "easy"; }, /act II: bouts needs a difficulty/);
  expectError("bosses", (data) => { data.acts[0].elites[0].bossProfileId = "DDB-CHR-CORE-001"; }, /is not a Boss Profile/);
});

test("rule 8, the writing budget: boxes, teases, bridges, openers, special events, findings", () => {
  expectError("budget", (data) => { encounter(data, "enc-free-lunch").text[0].text = "x".repeat(241); }, /241 characters/);
  expectError("budget", (data) => { data.campaigns[0].tease = "x".repeat(121); }, /tease must be 1-120/);
  expectError("budget", (data) => { data.acts[0].opener = [data.acts[0].opener, data.acts[0].opener]; }, /exactly one box/);
  expectError("budget", (data) => { const event = special(data, "se-saturday"); event.boxes.push(event.boxes[0]); }, /5 boxes \(1-4\)/);
  expectError("budget", (data) => { special(data, "se-saturday").maxBoxes = 7; }, /only one special event/);
  expectError("budget", (data) => { data.rulings[0].findings[0] = "One. Two."; }, /one sentence per finding/);
  // The victory scene counts the signature the page adds as its last box (§8.1: four at most).
  expectError("budget", (data) => { data.finale.victory.push({ text: "The pen.", delivery: "stage_direction" }); }, /finale victory: 5 boxes with the signature/);
});

test("rule 9, effects: the vocabulary, and Corkboard and Desk Item references", () => {
  expectError("effects", (data) => { encounter(data, "enc-free-lunch").effects = { heal: 6 }; }, /unknown effect "heal"/);
  expectError("effects", (data) => { encounter(data, "enc-rescue-invoice").win.corkboard = "torn-nowhere"; }, /no Corkboard item torn-nowhere/);
  expectError("effects", (data) => { data.deskItems[0].effect = { damage: 2 }; }, /unknown effect "damage"/);
  expectError("effects", (data) => { encounter(data, "enc-finders-keepers").choices[0].effects.flag = "invented"; }, /unknown Night Book flag invented/);
  expectError("effects", (data) => { delete encounter(data, "enc-inventory-tag").availableAfter; }, /enc-inventory-tag: its reward precedent-equipment-person is learned only after 040-chapter-3/);
  expectError("effects", (data) => { encounter(data, "enc-carbon-offset").availableAfter = "021-chapter-1"; }, /enc-carbon-offset: its reward torn-carbon-offset/);
  expectError("effects", (data) => { data.incidents.push({ id: "inc-x", act: "V", eventId: "EVT-23", title: "X", text: "X.", choices: [{ label: "Pin", effects: { corkboard: "torn-carbon-offset" } }] }); }, /incident inc-x: its reward torn-carbon-offset/);
  expectError("effects", (data) => { data.deskItems[0].flag = "invented"; }, /deskItem .*: unknown Night Book flag invented/);
  // The Night Book's flags carry their words, and the tallied flag is one of them.
  expectError("references", (data) => { data.nightBook.flags[0].label = ""; }, /needs an id and a label/);
  expectError("references", (data) => { data.nightBook.tallyFlag = "invented"; }, /tallyFlag invented: not a Night Book flag/);
  expectError("references", (data) => { data.finale.speakerId = "STORY-NOBODY"; }, /finale speakerId: unknown speaker STORY-NOBODY/);
});

test("rule 10, the record, the rulings and the five exhibits agree", () => {
  expectError("record", (data) => { data.record[0].struckBy = 2; }, /struck by ruling 2/);
  expectError("record", (data) => { data.finale.claims[0].exhibit = 2; }, /different exhibit/);
  expectError("record", (data) => { data.corkboard = data.corkboard.filter((item) => item.exhibit !== 4); }, /exhibit 4 is missing/);
  // The hearing (M3): its act files its ruling, it waits for a scene of that act, its full ruling is whole.
  expectError("record", (data) => { data.finale.ruling = 5; }, /act VI files ruling 6/);
  expectError("record", (data) => { data.finale.opensAfter = "se-cold-open"; }, /not a special event of act VI/);
  expectError("record", (data) => { data.finale.fullRuling.findings.pop(); }, /fullRuling needs/);
  expectError("tone", (data) => { data.finale.fullRuling.orders = "Damn the copier."; }, /profanity/);
});

test("rule 11, coverage: an opener per act, Thursday Dinner and the Auditor everywhere", () => {
  expectError("coverage", (data) => { data.thursdayDinner = data.thursdayDinner.filter((entry) => entry.act !== "coda"); }, /no exchange for coda/);
  expectError("coverage", (data) => { data.auditor = data.auditor.filter((entry) => entry.act !== "finale"); }, /no line for finale/);
});

test("rule 12, tone: the Auditor and Clipwell never shout, nobody swears", () => {
  expectError("tone", (data) => { data.auditor[0].line = "JUST reconciling!"; }, /never shout/);
  expectError("tone", (data) => { data.finale.claims[0].claim = "It's SIGNED."; }, /never shout/);
  expectError("tone", (data) => { data.campaigns[0].bridge = "Damn the mustard."; }, /profanity/);
});
