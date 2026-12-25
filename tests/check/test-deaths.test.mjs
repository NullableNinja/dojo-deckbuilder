// A test file whose process dies before any test in it reports is named with how it ended (scripts/check/test-deaths.mjs,
// read by scripts/check/run-tests.mjs): the spec report alone says only "test failed" (#673's Story floor part).
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { deathNotice, testFileDeaths } from "../../scripts/check/test-deaths.mjs";

/** The TAP report node --test gives for test files with these bodies. */
function tapOf(bodies) {
  const dir = mkdtempSync(join(tmpdir(), "test-deaths-"));
  const files = Object.entries(bodies).map(([name, body]) => { const file = join(dir, `${name}.test.mjs`); writeFileSync(file, `import test from "node:test";\nimport assert from "node:assert/strict";\n${body}\n`); return file; });
  // A node --test started from inside a test reports to its parent runner unless it is told it is on its own.
  const { NODE_TEST_CONTEXT: _parent, ...env } = process.env;
  return { dir, tap: spawnSync(process.execPath, ["--test", "--test-reporter=tap", ...files], { encoding: "utf8", env }).stdout };
}

test("a file that exits or is killed mid-test is a death with its code or signal; a failed assertion is not", () => {
  const { dir, tap } = tapOf({
    exits: 'test("exits", async () => { await new Promise((r) => setTimeout(r, 50)); process.exit(3); });',
    killed: 'test("killed", async () => { await new Promise((r) => setTimeout(r, 50)); process.kill(process.pid, "SIGKILL"); });',
    asserts: 'test("asserts", () => { assert.equal(1, 2); });',
  });
  const deaths = testFileDeaths(tap).map((death) => ({ ...death, file: death.file.replace(`${dir}/`, "") })).sort((a, b) => a.file.localeCompare(b.file));
  assert.deepEqual(deaths, [{ file: "exits.test.mjs", exitCode: 3, signal: null }, { file: "killed.test.mjs", exitCode: null, signal: "SIGKILL" }]);
});

test("the notice says how the process ended and that it was a crash, not an assertion", () => {
  assert.match(deathNotice({ file: "tests/story/story-auto-floor.test.mjs", exitCode: null, signal: "SIGKILL" }), /^tests\/story\/story-auto-floor\.test\.mjs: its process was killed by SIGKILL \(on a CI runner, most often the out-of-memory killer\) before any test in it reported a failure\. That is a crash, not a failed assertion/);
  assert.match(deathNotice({ file: "a.test.mjs", exitCode: 134, signal: null }), /exited with code 134 \(an abort: V8 or a native crash\)/);
  assert.match(deathNotice({ file: "a.test.mjs", exitCode: 1, signal: null }), /exited with code 1 before any test/);
});

test("run-tests keeps a TAP copy beside the spec report unless the caller picks a reporter", async () => {
  const { readFileSync } = await import("node:fs");
  const source = readFileSync("scripts/check/run-tests.mjs", "utf8");
  assert.match(source, /"--test-reporter=spec", "--test-reporter-destination=stdout", "--test-reporter=tap", `--test-reporter-destination=\$\{tapFile\}`/);
  assert.match(source, /for \(const death of testFileDeaths\(readFileSync\(tapFile, "utf8"\)\)\) console\.error\(deathNotice\(death\)\)/);
});
