// engine/index.mjs, the engine's one public entry for the app: re-exports only (no side effects on import), and its
// hand-written types (engine/index.d.ts) declare exactly the names it exports.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("engine/index.mjs only re-exports: importing it runs no code of its own", () => {
  const code = read("engine/index.mjs").replace(/^\s*\/\/.*$/gm, "").replace(/export\s*\{[^}]*\}\s*from\s*"\.\/[^"]+\.mjs";/g, "").trim();
  assert.equal(code, "");
});

test("engine/index.d.ts declares every name engine/index.mjs exports, and nothing else", async () => {
  const exported = Object.keys(await import("../../engine/index.mjs")).sort();
  const declared = [...read("engine/index.d.ts").matchAll(/^export declare (?:function|const|let|class) (\w+)/gm)].map((match) => match[1]);
  assert.deepEqual([...new Set(declared)].sort(), exported);
});

test("TypeScript reaches the declarations through engine/index.d.mts", () => {
  assert.match(read("engine/index.d.mts"), /export \* from "\.\/index\.js";/);
});
