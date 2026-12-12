// Workflow check: the canonical source and its generated projection agree, the machine-readable rule contract is
// complete, and the Second Printing engine (built on that data) plays and replays deterministically in every mode.
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadSecondPrintingGameData } from "../../engine/rules-loader.mjs";
import { createSecondPrintingModeGame } from "../../engine/game-factory.mjs";
import { replayGame, replayMatches, replayDiff } from "../../engine/replay.mjs";
import { baselinePolicy } from "../../engine/bots/policies.mjs";

const root = fileURLToPath(new URL("../../", import.meta.url));
const readJson = async (path) => JSON.parse(await readFile(resolve(root, path), "utf8"));
const failures = [];
const warnings = [];
const fail = (message) => failures.push(message);
const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);

const [source, definition] = await Promise.all([readJson("content/dojo-game.json"), readJson("app/data/game-definition.json")]);
const data = await loadSecondPrintingGameData();

// Canonical source boundaries and browser/headless generated boundaries.
if (!same(source.definition, definition)) fail("generated game definition differs from content/dojo-game.json");
if (!same(source.rulesVersion, definition.rulesVersion) || !same(source.rulesRevision, definition.rulesRevision)) fail("canonical and generated rules metadata differ");
for (const path of ["app/cards/canonical-presentation.ts"]) {
  const text = await readFile(resolve(root, path), "utf8");
  if (!text.includes("./data/")) fail(`${path} does not visibly consume generated canonical data`);
}
if (!source.sourcePolicy?.authoritativeDirectory || !source.sourcePolicy.generatedFiles?.includes("app/data/game-definition.json")) fail("sourcePolicy does not describe canonical generation");

// Machine-readable rule contract.
const requiredDefinitionPaths = [
  ["mode", "startingHp"], ["mode", "maxRounds"], ["turn", "phases"], ["turn", "phaseRules"],
  ["economy", "market"], ["progression", "belts"], ["combat", "damageFloor"], ["starterDeck"],
];
for (const path of requiredDefinitionPaths) {
  let value = definition;
  for (const key of path) value = value?.[key];
  if (value === undefined || value === null) fail(`machine-readable definition is missing ${path.join(".")}`);
}
const phaseIds = new Set(definition.turn.phases);
for (const phase of definition.turn.phaseRules) if (!phaseIds.has(phase.id)) fail(`phase rule ${phase.id} is not in the phase sequence`);

// One deterministic Second Printing game per mode is the minimum runtime proof. Replay compares state, telemetry,
// card metrics, and invariants, not only winner/round count.
const runtime = {};
for (const [mode, config] of Object.entries({ "quick-duel": {}, "tag-team": { players: 2 }, "standard-clash": { players: 3 }, "dojo-drama": { players: 2 } })) {
  const original = createSecondPrintingModeGame(data, { seed: 9127, mode, ...config }).run({ policy: baselinePolicy, maxSteps: 200000 });
  const replayed = replayGame(data, original, { maxSteps: 200000 });
  if (!replayMatches(original, replayed)) fail(`${mode}: deterministic replay mismatch: ${replayDiff(original, replayed).join(", ")}`);
  if (original.invariantFailures.length) fail(`${mode}: runtime invariants failed: ${original.invariantFailures.join("; ")}`);
  if (original.unsupportedEffects) fail(`${mode}: ${original.unsupportedEffects} effects were not executable`);
  runtime[mode] = { winner: original.winner, reason: original.reason, rounds: original.rounds, replayMatches: replayMatches(original, replayed), invariantFailures: original.invariantFailures };
}

const report = {
  rulesVersion: definition.rulesVersion,
  rulesRevision: definition.rulesRevision,
  canonical: { source: "content/", generated: "app/data/", generatedBoundary: same(source.definition, definition) },
  edition: data.edition,
  runtime,
  warnings,
};
console.log(JSON.stringify(report, null, 2));
if (failures.length) { console.error("Workflow validation FAILED:\n" + failures.map((message) => ` - ${message}`).join("\n")); process.exitCode = 1; }
else console.error(`Workflow validation PASS — ${definition.rulesVersion}/${definition.rulesRevision}`);
