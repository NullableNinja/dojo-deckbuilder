import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { loadStoryCampaigns, loadStorySpeakers, storyCampaignProblems } from "../../scripts/story/story-campaigns.mjs";

const source = "content/living-dojo/source/personnel-v7";
const roster = JSON.parse(readFileSync(`${source}/roster.json`, "utf8"));
const supporting = JSON.parse(readFileSync(`${source}/supporting-cast.json`, "utf8")).supportingCast;
const contract = roster.runtimeContract ?? JSON.parse(readFileSync(`${source}/runtime-contract.json`, "utf8"));
const fighters = new Map(roster.fighters.map((fighter) => [fighter.id, fighter]));
const context = { fighterNames: new Map(roster.fighters.map((f) => [f.id, f.name])), speakers: loadStorySpeakers(supporting), delivery: contract.audiencePolicy?.delivery ?? {}, juniorIds: new Set(contract.audiencePolicy?.juniorFighterIds ?? []) };
const fighter = roster.fighters[0];
const line = (speakerId, text) => ({ kind: "dialogue", speakerId, text });
const valid = () => ({
  schemaVersion: 1, fighterId: fighter.id,
  opening: [{ kind: "narration", delivery: "night_book", text: "Entry. A casserole dish. Noted." }],
  ending: [{ kind: "narration", text: "Quiet night." }],
  chapters: Object.fromEntries(fighter.campaign.nodes.map((node) => [node.id, { scene: "Why these two fight now.", preMatch: [line(fighter.id, "Show me.")], victory: [line(node.opponentId, "Fine.")], defeat: [{ kind: "action", text: "Again." }] }])),
  storyMode: { tease: "A dish arrives.", bridge: "Noted." },
});
const problems = (script, id = fighter.id) => storyCampaignProblems(id, script, { ...context, fighter: fighters.get(id) });

test("a complete rewritten campaign passes", () => assert.deepEqual(problems(valid()), []));

test("a rewrite keeps the roster's chapters and the writing budget", () => {
  const script = valid();
  const [first] = fighter.campaign.nodes;
  delete script.chapters[first.id];
  script.chapters["made-up-chapter"] = script.chapters[fighter.campaign.nodes[1].id];
  script.opening.push({ kind: "narration", text: "x".repeat(241) });
  script.ending.push(line("NOBODY", "Who am I?"));
  const found = problems(script).join("\n");
  assert.match(found, /missing chapter/);
  assert.match(found, /not a chapter of this campaign/);
  assert.match(found, /241 characters/);
  assert.match(found, /unknown speaker NOBODY/);
});

test("narration has no speaker and silent fighters keep their delivery", () => {
  const script = valid();
  script.opening.push({ kind: "narration", speakerId: fighter.id, text: "Hello." });
  const silent = Object.entries(context.delivery).find(([, how]) => how !== "spoken");
  if (silent) script.ending.push({ kind: "dialogue", speakerId: silent[0], delivery: "spoken", text: "Words." });
  const found = problems(script).join("\n");
  assert.match(found, /narration beats have no speakerId/);
  if (silent) assert.match(found, /always uses delivery/);
});

test("every rewritten campaign in content/story/campaigns is valid", () => {
  for (const [id, script] of loadStoryCampaigns()) assert.deepEqual(problems(script, id), [], id);
});
