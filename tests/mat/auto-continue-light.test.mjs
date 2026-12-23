// The Ladder's chain (app/mat/auto-continue.ts) and the result id it files Personnel under (app/result/result-id.ts)
// stay framework-free: nothing they import reaches React, so the chain runs and is tested in Node like the engine.
import assert from "node:assert/strict";
import test from "node:test";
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
