// The shared veteran fixture (tests/fixtures/veteran-device.mjs) is a real save: with every record reader the app
// declares loaded at once, each record the fixture holds reads with its own reader, so no test that uses the fixture
// is measuring or loading text the app would set aside (app/platform/record-screen.ts). A record a new module reads
// with a reader of its own needs a value in its real shape in tests/fixtures/veteran-records.mjs.
import "../helpers/unreadable-world.mjs";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
/** A module that declares a record reader: a defineRecord record, or registerReadable. */
const DECLARES_A_READER = /\b(defineRecord|registerReadable)\s*[<(]/;

/** Every app module that declares a record reader, repo-relative. */
function readerModules(dir = join(ROOT, "app")) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return readerModules(path);
    return /\.tsx?$/.test(entry.name) && !entry.name.endsWith(".d.ts") && DECLARES_A_READER.test(readFileSync(path, "utf8")) ? [relative(ROOT, path)] : [];
  });
}

const modules = readerModules();
for (const path of modules) await import(new URL(`../../${path}`, import.meta.url).href);
const { readerFor } = await import("../../app/platform/unreadable-saves.ts");
const { veteranStorageEntries } = await import("../fixtures/veteran-device.mjs");

test("every record in the veteran fixture reads with its own reader, with every reader loaded", () => {
  const entries = Object.entries(veteranStorageEntries());
  const read = entries.filter(([key]) => readerFor(key));
  assert.ok(modules.length > 40 && read.length > 40, `${modules.length} reader modules, ${read.length} fixture records with a reader: the sweep found the readers`);
  const unreadable = read.filter(([key, text]) => !readerFor(key).readable(text)).map(([key]) => `${key} (${readerFor(key).label})`);
  assert.deepEqual(unreadable, [], "records the fixture holds that their own reader sets aside");
});
