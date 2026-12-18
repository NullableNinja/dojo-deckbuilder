// The test runner's collection (scripts/check/run-tests.mjs): every test file under tests/ runs, however deep it sits,
// fixtures aside, and a test file the runner would not run (another extension) is refused rather than silently left out.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { allTestFiles } from "../../scripts/check/run-tests.mjs";

function scratch(files) {
  const root = mkdtempSync(join(tmpdir(), "run-tests-"));
  for (const file of files) { mkdirSync(join(root, file, ".."), { recursive: true }); writeFileSync(join(root, file), ""); }
  return root;
}

test("test files at any depth are collected, fixtures and helpers are not", () => {
  const root = scratch(["tests/top.test.mjs", "tests/a/one.test.mjs", "tests/a/b/deep.test.mjs", "tests/a/b/c/deeper.test.mjs", "tests/fixtures/f.test.mjs", "tests/a/helper.mjs"]);
  try {
    assert.deepEqual(allTestFiles(root), ["tests/a/b/c/deeper.test.mjs", "tests/a/b/deep.test.mjs", "tests/a/one.test.mjs", "tests/top.test.mjs"]);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("a test file with an extension the runner does not run is refused", () => {
  const root = scratch(["tests/a/one.test.mjs", "tests/a/two.test.js"]);
  try {
    assert.throws(() => allTestFiles(root), /tests\/a\/two\.test\.js would never run/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("the repository's own tests are all collected", () => {
  const files = allTestFiles();
  assert.ok(files.length > 300, `only ${files.length} test files collected`);
  assert.ok(files.includes("tests/build/run-tests.test.mjs"));
});
