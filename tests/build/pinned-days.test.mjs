// No test or script takes its day from the real clock by leaving a date out (the test-integrity lane, Dec 24). The
// APIs below fall back to today when their date is left out: a Ladder run takes that day's Building Notice, the memos
// and the Daily Bout are the day's, a week key is this week's. A test that calls one without its date checks a different
// day every day it runs, and fails on the day the content turns (ladder-pay-preview, Dec 24). Each call in tests/ and
// scripts/ must pass its date, or its file must pin the clock first (tests/helpers/fixed-today.mjs). A call is read by
// what its file imports, so a test's own wrapper of the same name is judged by what it passes inside.
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, resolve, dirname } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const root = fileURLToPath(new URL("../../", import.meta.url));

/** Each day-reading API by the module that exports it, and the place of its date among its arguments. */
const DAY_READERS = {
  "engine/ladder/run.mjs": { newRun: 2, todaysNotice: 0 },
  "app/ladder/ladder-run.ts": { newRun: 2, todaysNotice: 0 }, // re-exports engine/ladder/run.mjs
  "engine/run/memo.mjs": { memoEventOn: 0, memoOfTheDay: 0 },
  "engine/table-rules/memo.mjs": { dailyMemo: 0, presetsOn: 0 },
  "engine/content/fighter-import.mjs": { isoWeek: 0, firstWeekAfter: 0 },
  "app/today/daily-launch.ts": { todaysBout: 0 },
  "app/today/quarterly-review.ts": { weekKey: 0 },
  "app/today/local-day.ts": { localDay: 0, localDayNumber: 0 },
  "app/today/daily-bout.ts": { utcDay: 0 },
  "app/today/activity-schedule.ts": { bulletinActivities: 0 },
  "app/today/open-tasks-facts.ts": { readTaskFacts: 0 },
};

/**
 * Files that read today on purpose, and why. Kept short: a new entry needs a reason a reviewer accepts.
 * The a11y probe opens today's own Daily Bout result on a live page, as a player would see it today.
 */
const READS_TODAY = new Set(["scripts/probes/a11y-states.mjs"]);

const walk = (dir) => readdirSync(dir).flatMap((name) => { const path = join(dir, name); return statSync(path).isDirectory() ? (name === "node_modules" ? [] : walk(path)) : [path]; });
const sources = () => [...walk(join(root, "tests")), ...walk(join(root, "scripts"))].filter((path) => /\.(mjs|js|ts)$/.test(path));

/** The calls in one file that leave a day-reader's date out (empty when the file pins its clock). */
export function undatedCalls(path, text = readFileSync(path, "utf8")) {
  const file = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true);
  const readers = new Map();
  let pinned = false;
  for (const statement of file.statements) {
    if (!ts.isImportDeclaration(statement)) continue;
    const from = statement.moduleSpecifier.text;
    if (from.endsWith("helpers/fixed-today.mjs")) pinned = true;
    const module = relative(root, resolve(dirname(path), from)).split("\\").join("/");
    const names = DAY_READERS[module];
    const bound = statement.importClause?.namedBindings;
    if (!names || !bound || !ts.isNamedImports(bound)) continue;
    for (const element of bound.elements) {
      const imported = (element.propertyName ?? element.name).text;
      if (imported in names) readers.set(element.name.text, { imported, at: names[imported] });
    }
  }
  if (pinned || !readers.size) return [];
  const found = [];
  const visit = (node) => {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && readers.has(node.expression.text)) {
      const { imported, at } = readers.get(node.expression.text);
      // A spread at or before the date's place may or may not carry it; one after it cannot hide it.
      const spread = node.arguments.slice(0, at + 1).some((argument) => ts.isSpreadElement(argument));
      if (spread || node.arguments.length <= at) found.push(`${relative(root, path)}:${file.getLineAndCharacterOfPosition(node.getStart()).line + 1} ${imported}(${spread ? "…spread" : node.arguments.length} arguments) leaves its date out`);
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return found;
}

/** Whether `module` exports a function `name`: declared there, or in a module it re-exports with `export * from`. */
function exports(module, name, seen = new Set()) {
  if (seen.has(module)) return false;
  seen.add(module);
  const source = readFileSync(join(root, module), "utf8");
  if (new RegExp(`export (async )?function ${name}\\b|export const ${name}\\b`).test(source)) return true;
  return [...source.matchAll(/export \* from "([^"]+)"/g)].some(([, from]) => exports(relative(root, resolve(dirname(join(root, module)), from)).split("\\").join("/"), name, seen));
}

test("every call in tests and scripts to an API that falls back to today passes its date, or its file pins the clock", () => {
  const files = sources();
  assert.ok(files.length > 500, `the sweep reads the tests and scripts (${files.length} files)`);
  const undated = files.filter((path) => !READS_TODAY.has(relative(root, path))).flatMap((path) => undatedCalls(path));
  assert.deepEqual(undated, [], "pass the date (a fixed ISO day), or import tests/helpers/fixed-today.mjs first");
});

test("the sweep catches an undated call, a spread and an alias, and lets a dated call or a pinned file through", () => {
  const probe = join(root, "tests/build/probe.test.mjs");
  const read = (code) => undatedCalls(probe, code);
  const ladder = 'import { newRun, todaysNotice as notice } from "../../engine/ladder/run.mjs";\n';
  assert.equal(read(`${ladder}newRun("F", 7);`).length, 1, "a run without its start date");
  assert.equal(read(`${ladder}newRun(...args);`).length, 1, "a spread cannot show its date");
  assert.equal(read(`${ladder}notice();`).length, 1, "an alias is still the day-reader");
  assert.deepEqual(read(`${ladder}newRun("F", 7, "2026-12-14T12:00:00.000Z"); notice(new Date(0));`), []);
  assert.deepEqual(read(`import "../helpers/fixed-today.mjs";\n${ladder}newRun("F", 7);`), [], "a pinned file reads a fixed today");
  assert.deepEqual(read('const newRun = () => 1; newRun();'), [], "a function of the same name from elsewhere is not judged");
  // The list stays true to the code: each module still exports each day-reader named for it (itself, or through an
  // `export * from` it names).
  for (const [module, names] of Object.entries(DAY_READERS)) {
    for (const name of Object.keys(names)) assert.ok(exports(module, name), `${module} exports ${name}`);
  }
});
