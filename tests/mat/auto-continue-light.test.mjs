// The Ladder's chain (app/mat/auto-continue.ts) and the result id it files Personnel under (app/result/result-id.ts)
// stay framework-free: nothing they import reaches React, so the chain runs and is tested in Node like the engine.
import assert from "node:assert/strict";
import test from "node:test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { importReach } from "../helpers/import-reach.mjs";

const root = new URL("../../", import.meta.url).pathname;

for (const file of ["app/mat/auto-continue.ts", "app/result/result-id.ts"]) {
  test(`${file} pulls in no React`, () => {
    const { files, packages } = importReach(root + file);
    assert.ok(files.size > 1, "it imports what it uses");
    assert.deepEqual([...packages].filter((name) => /^react(-dom)?($|\/)/.test(name)), [], "react is not reached");
  });
}

test("result-id.ts stays tiny: a handful of modules, none of them the filing or the career store", () => {
  const { files } = importReach(root + "app/result/result-id.ts");
  assert.ok(files.size <= 10, `${files.size} modules`);
  for (const heavy of ["app/result/match-filing.ts", "app/career/career.ts"]) assert.ok(![...files].some((path) => path.endsWith(heavy)), `${heavy} is not reached`);
});

// The chain re-exports (career.ts among others), so the walk follows `export … from` and bare imports as well; a
// type-only import or re-export is erased and pulls in nothing.
test("the walk follows a re-export and a bare import to React, and skips what is type-only", () => {
  const dir = mkdtempSync(join(tmpdir(), "import-reach-"));
  const write = (name, text) => writeFileSync(join(dir, name), text);
  write("hook.ts", 'import { useState } from "react";\nexport const useThing = () => useState(0);\n');
  write("styles.ts", 'import "react-dom";\n');
  write("types.ts", 'import type { ReactNode } from "react";\nexport type Node = ReactNode;\n');
  write("reexports.ts", 'export { useThing } from "./hook.ts";\nexport type { Node } from "./types.ts";\n');
  write("bare.ts", 'import "./styles.ts";\n');
  write("typed.ts", 'export type { Node } from "./types.ts";\nimport type { useThing } from "./hook.ts";\n');
  assert.deepEqual([...importReach(join(dir, "reexports.ts")).packages], ["react"], "a re-export reaches React");
  assert.deepEqual([...importReach(join(dir, "bare.ts")).packages], ["react-dom"], "a bare import reaches react-dom");
  assert.deepEqual([...importReach(join(dir, "typed.ts")).packages], [], "type-only imports and re-exports reach nothing");
});
