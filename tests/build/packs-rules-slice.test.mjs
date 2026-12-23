// The browser reads the packs rules from a generated copy (app/data/packs-rules.json, scripts/lib/shell-slices.mjs)
// without the file's design notes. The career store builds the economy at Home's first paint, so the notes, half the
// file's bytes, rode in the shell. The copy must lose only words no page shows, and every app reader must take it.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { SHELL_SLICES } from "../../scripts/lib/shell-slices.mjs";

const slice = SHELL_SLICES.find((entry) => entry.path === "app/data/packs-rules.json");
const full = JSON.parse(readFileSync("content/packs.json", "utf8"));

/** Every value stored under one of `fields`, at any depth. */
function valuesUnder(value, fields, found = []) {
  if (Array.isArray(value)) value.forEach((item) => valuesUnder(item, fields, found));
  else if (value && typeof value === "object") for (const [field, inner] of Object.entries(value)) (fields.includes(field) ? found.push(inner) : valuesUnder(inner, fields, found));
  return found;
}

const appModules = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? appModules(join(dir, entry.name))
  : /\.(ts|tsx|mjs)$/.test(entry.name) && !/\.test\./.test(entry.name) ? [join(dir, entry.name)] : []));

test("the rules copy drops only design notes: every dropped field holds words, never a rule", () => {
  const dropped = valuesUnder(full, slice.dropEverywhere);
  assert.ok(dropped.length > 0);
  for (const value of dropped) assert.equal(typeof value, "string");
});

test("the rules copy keeps every top-level key of packs.json but the schema link and the file's description", () => {
  assert.deepEqual(Object.keys(full).filter((key) => !slice.keys.includes(key)), ["$schema", "description"]);
});

test("no app module imports content/packs.json: each reads the rules copy", () => {
  const readers = appModules("app").filter((path) => /^import [^\n]*content\/packs\.json/m.test(readFileSync(path, "utf8")));
  assert.deepEqual(readers, []);
  assert.match(readFileSync(slice.reader, "utf8"), /^import [^\n]*\.\.\/data\/packs-rules\.json/m);
});

/** The name a module gives the rules copy it imports ("packsJson", "packs"), or null when it imports none. */
const rulesBinding = (source) => source.match(/^import (\w+) from "[^"]*\/data\/packs-rules\.json"/m)?.[1] ?? null;

test("no app module reads a dropped note through the rules copy, whatever cast hides it from TypeScript", () => {
  const dropped = slice.dropEverywhere.join("|");
  const readsDropped = (name) => new RegExp(`\\b${name}\\b[^;\\n]*\\.(?:${dropped})\\b`);
  const offenders = appModules("app").flatMap((path) => {
    const source = readFileSync(path, "utf8");
    const names = [rulesBinding(source), "economy\\.packs"].filter(Boolean);
    return source.split("\n").flatMap((line, at) => (names.some((name) => readsDropped(name).test(line)) ? [`${path}:${at + 1}`] : []));
  });
  assert.deepEqual(offenders, [], "a page would show blank text: read the note from content/packs.json, or keep the field in the copy");
  assert.ok(readsDropped("packsJson").test("const RULES = (packsJson.earnRules as { clearance?: ClearanceRules }).clearance?.summary;"), "the guard sees a read behind a cast");
});

