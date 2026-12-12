// Checks the rewritten campaign scripts in content/story/campaigns against the roster's structure and the writing
// rules (scripts/story/story-campaigns.mjs). Prints one line per problem and exits 1 if there are any.
//   node scripts/story/check-story-campaigns.mjs [fighterId ...]
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { loadStoryCampaigns, loadStorySpeakers, storyCampaignProblems } from "./story-campaigns.mjs";

const source = "content/living-dojo/source/personnel-v7";
const roster = JSON.parse(readFileSync(join(source, "roster.json"), "utf8"));
const supporting = JSON.parse(readFileSync(join(source, "supporting-cast.json"), "utf8")).supportingCast;
const contract = roster.runtimeContract ?? JSON.parse(readFileSync(join(source, "runtime-contract.json"), "utf8"));
const fighters = new Map(roster.fighters.map((fighter) => [fighter.id, fighter]));
const context = {
  fighterNames: new Map(roster.fighters.map((fighter) => [fighter.id, fighter.name])),
  speakers: loadStorySpeakers(supporting),
  delivery: contract.audiencePolicy?.delivery ?? {},
  juniorIds: new Set(contract.audiencePolicy?.juniorFighterIds ?? []),
};
const only = new Set(process.argv.slice(2));
const scripts = [...loadStoryCampaigns()].filter(([id]) => !only.size || only.has(id));
const problems = scripts.flatMap(([id, script]) => storyCampaignProblems(id, script, { ...context, fighter: fighters.get(id) }));
for (const line of problems) console.log(line);
console.log(`Story campaigns: ${scripts.length} of ${roster.fighters.length} rewritten, ${problems.length} problem${problems.length === 1 ? "" : "s"}.`);
process.exitCode = problems.length ? 1 : 0;
