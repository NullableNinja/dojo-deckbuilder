// The mat plays a copy of the Second Printing runtime without the design notes (app/data/second-printing-play.json,
// scripts/lib/shell-slices.mjs). It must keep everything the engine reads, and the mat must not reach the full runtime
// through any static import, or the notes (about 70 KB gzip) ride back into Play's and the mat's download.
import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, resolve } from "node:path";
import test from "node:test";
import { SHELL_SLICES } from "../../scripts/lib/shell-slices.mjs";

const NOTES = ["decision", "weakness", "ruling", "example", "reminder", "archetypes"];
const full = JSON.parse(readFileSync("content/editions/second-printing/runtime.json", "utf8"));
const play = JSON.parse(readFileSync("app/data/second-printing-play.json", "utf8"));

test("the play copy is the runtime card for card, without exactly the design notes", () => {
  assert.deepEqual(SHELL_SLICES.find((slice) => slice.path === "app/data/second-printing-play.json").omit, { cards: NOTES });
  assert.equal(play.cards.length, full.cards.length);
  play.cards.forEach((card, index) => {
    const source = full.cards[index];
    for (const field of NOTES) assert.equal(field in card, false, `${card.catalogId} carries no ${field}`);
    assert.deepEqual(card, Object.fromEntries(Object.entries(source).filter(([field]) => !NOTES.includes(field))), card.catalogId);
  });
  assert.deepEqual(play.programs, full.programs);
  assert.deepEqual(play.learnedCombos, full.learnedCombos);
});

test("no engine module reads a design note", () => {
  const STATIC = /^\s*(?:import|export)\s+(?!type\b)(?:[^'"]*?\sfrom\s*)?["']([^"']+)["']/gm;
  const seen = new Set(), queue = [resolve("app/mat/engine-session.ts")];
  while (queue.length) {
    const file = queue.shift();
    if (seen.has(file) || !/\.(?:ts|tsx|mjs)$/.test(file)) continue;
    seen.add(file);
    for (const match of readFileSync(file, "utf8").matchAll(STATIC)) {
      if (!match[1].startsWith(".")) continue;
      const base = resolve(dirname(file), match[1]);
      const next = [base, `${base}.ts`, `${base}.tsx`, `${base}.mjs`].find((path) => existsSync(path) && statSync(path).isFile());
      if (next) queue.push(next);
    }
  }
  const engine = [...seen].filter((file) => file.includes("/engine/"));
  assert.ok(engine.length > 20, "the walk reaches the engine");
  for (const file of engine) assert.doesNotMatch(readFileSync(file, "utf8"), /\.(?:decision|weakness|ruling|example|reminder|archetypes)\b/, file);
});

test("the mat's readers import the play copy, never the full runtime", () => {
  for (const reader of ["app/mat/engine-session.ts", "engine/ladder/kit.mjs", "app/today/quarterly-review-panel.tsx"]) {
    const source = readFileSync(reader, "utf8");
    assert.match(source, /second-printing-play\.json/, reader);
    assert.doesNotMatch(source, /^import[^\n]*second-printing\/runtime\.json/m, reader);
  }
});
