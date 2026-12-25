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
 * The calls that read today on purpose, by file and API, with how many there are, and why. Kept short: a new entry
 * needs a reason a reviewer accepts. The a11y probe opens today's own Daily Bout result on a live page, as a player
 * would see it today (its one `localDayNumber()`); anything else undated in that file still fails.
 */
const READS_TODAY = { "scripts/probes/a11y-states.mjs": { localDayNumber: 1 } };

const walk = (dir) => readdirSync(dir).flatMap((name) => { const path = join(dir, name); return statSync(path).isDirectory() ? (name === "node_modules" ? [] : walk(path)) : [path]; });
const sources = () => [...walk(join(root, "tests")), ...walk(join(root, "scripts"))].filter((path) => /\.(mjs|js|ts)$/.test(path));

/** The day-readers a module specifier names, from the file at `path` (null when it names none). */
const readersOf = (path, from) => DAY_READERS[relative(root, resolve(dirname(path), from)).split("\\").join("/")] ?? null;
/** `import("…")` or `await import("…")`: the specifier it loads, else null. */
function dynamicImport(node) {
  let call = node;
  while (call && (ts.isAwaitExpression(call) || ts.isParenthesizedExpression(call))) call = call.expression;
  return call && ts.isCallExpression(call) && call.expression.kind === ts.SyntaxKind.ImportKeyword && ts.isStringLiteral(call.arguments[0]) ? call.arguments[0].text : null;
}

/**
 * What a file binds to day-readers, in every form the repo uses: named imports, `import * as ns`, and names or a
 * namespace taken from `await import("…")` anywhere in the file; and whether it pins the clock (a static import of
 * tests/helpers/fixed-today.mjs).
 */
function dayBindings(path, file) {
  const readers = new Map(), namespaces = new Map();
  let pinned = false;
  const bindNames = (elements, names) => { for (const element of elements) { const imported = (element.propertyName ?? element.name).text; if (imported in names && ts.isIdentifier(element.name)) readers.set(element.name.text, { imported, at: names[imported] }); } };
  for (const statement of file.statements) {
    if (!ts.isImportDeclaration(statement)) continue;
    if (statement.moduleSpecifier.text.endsWith("helpers/fixed-today.mjs")) pinned = true;
    const names = readersOf(path, statement.moduleSpecifier.text), bound = statement.importClause?.namedBindings;
    if (!names || !bound) continue;
    if (ts.isNamedImports(bound)) bindNames(bound.elements, names);
    else if (ts.isNamespaceImport(bound)) namespaces.set(bound.name.text, names);
  }
  const visit = (node) => {
    const from = ts.isVariableDeclaration(node) && node.initializer ? dynamicImport(node.initializer) : null;
    const names = from && readersOf(path, from);
    if (names && ts.isObjectBindingPattern(node.name)) bindNames(node.name.elements, names);
    else if (names && ts.isIdentifier(node.name)) namespaces.set(node.name.text, names);
    ts.forEachChild(node, visit);
  };
  visit(file);
  return { readers, namespaces, pinned };
}

/** The day-reader a call runs, with its date's place: a bound name, `ns.name(…)`, or `(await import("…")).name(…)`. */
function readerCalled(path, call, { readers, namespaces }) {
  const callee = call.expression;
  if (ts.isIdentifier(callee)) return readers.get(callee.text) ?? null;
  if (!ts.isPropertyAccessExpression(callee)) return null;
  const owner = callee.expression;
  const names = ts.isIdentifier(owner) ? namespaces.get(owner.text) : (dynamicImport(owner) && readersOf(path, dynamicImport(owner)));
  const imported = callee.name.text;
  return names && imported in names ? { imported, at: names[imported] } : null;
}

/** The calls in one file that leave a day-reader's date out (empty when the file pins its clock). */
export function undatedCalls(path, text = readFileSync(path, "utf8")) {
  const file = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true);
  const bindings = dayBindings(path, file);
  if (bindings.pinned) return [];
  const found = [];
  const visit = (node) => {
    const reader = ts.isCallExpression(node) ? readerCalled(path, node, bindings) : null;
    if (reader) {
      // A spread at or before the date's place may or may not carry it; one after it cannot hide it.
      const spread = node.arguments.slice(0, reader.at + 1).some((argument) => ts.isSpreadElement(argument));
      if (spread || node.arguments.length <= reader.at) found.push({ imported: reader.imported, line: `${relative(root, path)}:${file.getLineAndCharacterOfPosition(node.getStart()).line + 1} ${reader.imported}(${spread ? "…spread" : node.arguments.length} arguments) leaves its date out` });
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return found;
}

/** A file's undated calls less the ones READS_TODAY allows it (by API and count), as report lines. */
function unexcused(path) {
  const allowed = { ...(READS_TODAY[relative(root, path)] ?? {}) };
  return undatedCalls(path).filter(({ imported }) => !(allowed[imported] > 0 && (allowed[imported] -= 1, true))).map(({ line }) => line);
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
  const undated = files.flatMap((path) => unexcused(path));
  assert.deepEqual(undated, [], "pass the date (a fixed ISO day), or import tests/helpers/fixed-today.mjs first");
});

test("the sweep catches an undated call, a spread and an alias, and lets a dated call or a pinned file through", () => {
  const probe = join(root, "tests/build/probe.test.mjs");
  const read = (code) => undatedCalls(probe, code).map(({ line }) => line);
  const ladder = 'import { newRun, todaysNotice as notice } from "../../engine/ladder/run.mjs";\n';
  assert.equal(read(`${ladder}newRun("F", 7);`).length, 1, "a run without its start date");
  assert.equal(read(`${ladder}newRun(...args);`).length, 1, "a spread cannot show its date");
  assert.equal(read(`${ladder}notice();`).length, 1, "an alias is still the day-reader");
  assert.deepEqual(read(`${ladder}newRun("F", 7, "2026-12-14T12:00:00.000Z"); notice(new Date(0));`), []);
  assert.deepEqual(read(`import "../helpers/fixed-today.mjs";\n${ladder}newRun("F", 7);`), [], "a pinned file reads a fixed today");
  assert.deepEqual(read('const newRun = () => 1; newRun();'), [], "a function of the same name from elsewhere is not judged");
  // The repo's other forms: names or a namespace from a dynamic import, a static namespace, a call on the import itself.
  const at = '"../../app/ladder/ladder-run.ts"';
  assert.equal(read(`async function f() { const { newRun, todaysNotice: notice } = await import(${at}); newRun("F", 7); notice(); }`).length, 2, "names destructured from await import()");
  assert.equal(read(`async function f() { const ladder = await import(${at}); ladder.newRun("F", 7); }`).length, 1, "a namespace from await import()");
  assert.equal(read(`import * as ladder from ${at};\nladder.newRun("F", 7);`).length, 1, "import * as");
  assert.equal(read(`async function f() { (await import(${at})).newRun("F", 7); }`).length, 1, "a call on the import itself");
  assert.deepEqual(read(`import * as ladder from ${at};\nladder.newRun("F", 7, "2026-12-14T12:00:00.000Z"); ladder.stopsFor({});`), [], "dated, or not a day-reader");
  // The probe's exception covers its one localDayNumber() and nothing else in that file.
  assert.deepEqual(READS_TODAY, { "scripts/probes/a11y-states.mjs": { localDayNumber: 1 } });
  assert.equal(undatedCalls(join(root, "scripts/probes/a11y-states.mjs")).length, 1, "the probe reads today in exactly one call");
  // The list stays true to the code: each module still exports each day-reader named for it (itself, or through an
  // `export * from` it names).
  for (const [module, names] of Object.entries(DAY_READERS)) {
    for (const name of Object.keys(names)) assert.ok(exports(module, name), `${module} exports ${name}`);
  }
});
