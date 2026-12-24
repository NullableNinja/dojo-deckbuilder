// The Playwright action's dependency check (.github/actions/playwright/install-chromium.sh, `missing`) run against a
// stand-in `npx`: only Playwright's two answers count, and a dry run that fails, or says nothing, is a failure rather
// than "nothing missing" (decision B42; the silent pass the code desk and Codex caught on #643).
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

const SCRIPT = readFileSync(".github/actions/playwright/install-chromium.sh", "utf8");
const MISSING = SCRIPT.slice(SCRIPT.indexOf("missing() {"), SCRIPT.indexOf("\n}\n", SCRIPT.indexOf("missing() {")) + 2);

/** Runs `missing` with an `npx` that prints `output` and exits with `code`: its status and what it printed. */
function check(output, code) {
  const dir = mkdtempSync(join(tmpdir(), "playwright-deps-"));
  writeFileSync(join(dir, "npx"), `#!/usr/bin/env bash\nprintf '%b' ${JSON.stringify(output)}\nexit ${code}\n`);
  chmodSync(join(dir, "npx"), 0o755);
  const run = spawnSync("bash", ["-c", `set -euo pipefail\n${MISSING}\nmissing`], { env: { ...process.env, PATH: `${dir}:${process.env.PATH}` }, encoding: "utf8" });
  return { status: run.status, packages: run.stdout.trim().split("\n").filter(Boolean) };
}

test("all installed: Playwright's own words and exit 0 read as nothing missing", () => {
  assert.deepEqual(check("All system dependencies are installed.\n", 0), { status: 0, packages: [] });
});

test("a missing list reads as its packages", () => {
  assert.deepEqual(check("Missing system dependencies (2):\n  fonts-wqy-zenhei\n  libxkbcommon0\n", 1), { status: 0, packages: ["fonts-wqy-zenhei", "libxkbcommon0"] });
});

test("a failed dry run is a failure, never an empty list", () => {
  assert.equal(check("Error: 'apt-get install -s' exited with code 100:\nE: Unmet dependencies\n", 1).status, 1, "exit 1 without the list");
  assert.equal(check("", 0).status, 1, "exit 0 without Playwright's all-installed line");
  assert.equal(check("Segmentation fault\n", 139).status, 1, "any other exit");
});
