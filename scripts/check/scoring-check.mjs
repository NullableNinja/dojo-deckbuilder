#!/usr/bin/env node
// npm run scoring:check: content/scoring.json against content/scoring.schema.json and the engine's event kinds
// (engine/scoring.mjs). Prints each problem in plain words and exits 1 if there is any.
import { readFile } from "node:fs/promises";
import { scoringFileProblems } from "../../engine/scoring.mjs";

const root = new URL("../../", import.meta.url);
const readJson = async (path) => JSON.parse(await readFile(new URL(path, root), "utf8"));

const [doc, schema] = await Promise.all([readJson("content/scoring.json"), readJson("content/scoring.schema.json")]);
const problems = scoringFileProblems(doc, schema);
if (problems.length) {
  for (const problem of problems) console.error(`content/scoring.json: ${problem}`);
  process.exit(1);
}
console.log(`Scoring vocabulary OK: ${doc.rules.length} rules, ${doc.clauses.length} clauses.`);
