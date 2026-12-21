// tests/helpers/import-transpiled.mjs: a test imports exactly the transpile it built. Worktrees and lanes that share one
// node_modules (symlinked across branches) used to race on fixed file names under node_modules/.cache, so a run could
// import another branch's code (the bout-reel-host flake, Dec 21). Names are keyed on content and written whole.
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { importTranspiled, transpiledPath } from "../helpers/import-transpiled.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const CACHE = "import-transpiled-test";

test("two branches' transpiles of one module get two files; each import gets its own code", async () => {
  const mine = "export const branch = 'mine';";
  const theirs = "export const branch = 'theirs';";
  assert.notEqual(transpiledPath(CACHE, "module", mine), transpiledPath(CACHE, "module", theirs));
  // The old race: mine written, theirs written over it, then mine imported. Here theirs lands beside mine instead.
  const first = importTranspiled(CACHE, "module", mine);
  await importTranspiled(CACHE, "module", theirs);
  assert.equal((await first).branch, "mine");
  assert.equal((await importTranspiled(CACHE, "module", theirs)).branch, "theirs");
});

test("the same transpile is written once and never left half-written", async () => {
  const js = `export const stamp = ${JSON.stringify(String(Math.floor(Date.now() / 86_400_000)))};`;
  await importTranspiled(CACHE, "once", js);
  const written = statSync(transpiledPath(CACHE, "once", js)).mtimeMs;
  await importTranspiled(CACHE, "once", js);
  assert.equal(statSync(transpiledPath(CACHE, "once", js)).mtimeMs, written, "not written again");
  assert.deepEqual(readdirSync(join(root, "node_modules/.cache", CACHE)).filter((name) => name.endsWith(".tmp")), [], "no temporary file left");
});

test("no test writes a fixed file under node_modules/.cache: they import through the helper", () => {
  const offenders = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (entry.name.endsWith(".mjs") && !path.endsWith("import-transpiled.mjs") && !path.endsWith("import-transpiled.test.mjs") && /node_modules\/\.cache/.test(readFileSync(path, "utf8"))) offenders.push(path.slice(root.length + 1));
    }
  };
  walk(join(root, "tests"));
  assert.deepEqual(offenders, []);
});
