// CI checks out one commit, never the whole history (decision B40). The repository's history is gigabytes of art, and a
// full-history checkout took 2 to 17 minutes by GitHub's load: on batch #602 it ate 17 of job-floor's 25 minutes. A job
// that compares the change with its base fetches the base commit alone, one commit deep.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";

const WORKFLOWS = [".github/workflows/ci.yml", ".github/workflows/deploy-pages.yml", ".github/workflows/art-intake.yml", ".github/workflows/mobile-performance.yml"];
const read = (path) => (existsSync(path) ? readFileSync(path, "utf8") : "");

test("no workflow checks out the whole history", () => {
  for (const path of WORKFLOWS) assert.doesNotMatch(read(path), /fetch-depth:\s*0\b/, path);
});

test("every use of the base commit fetches it first, one commit deep, and the path diff compares two commits", () => {
  const ci = read(".github/workflows/ci.yml");
  const uses = ci.split("\n").filter((line) => /"\$BASE_SHA"/.test(line) && !/git fetch/.test(line));
  assert.equal(uses.length, 4, "the two floors' and the boss bands' path diffs, and battle-perf's base worktree");
  assert.equal((ci.match(/git fetch --no-tags --depth=1 origin "\$BASE_SHA"/g) ?? []).length, 4);
  assert.doesNotMatch(ci, /"\$BASE_SHA"\.\.\.HEAD/, "a three-dot diff needs the merge base, which a shallow checkout lacks");
  for (const block of ci.split(/\n(?=\s+- name: )/).filter((step) => /"\$BASE_SHA"/.test(step))) {
    assert.ok(block.indexOf("git fetch --no-tags --depth=1") < block.search(/git (diff|worktree)/), "the fetch comes before the base is read");
  }
});
