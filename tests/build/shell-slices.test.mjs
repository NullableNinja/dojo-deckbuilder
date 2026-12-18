// The shell slices (scripts/lib/shell-slices.mjs) are small generated copies of what Home's first paint reads from big
// content files. They must match their sources, and the shell readers must import the slice, not the big file, or the
// big file rides back into Home's first-paint JavaScript.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { expectedShellSlices, SHELL_SLICES } from "../../scripts/lib/shell-slices.mjs";

const root = new URL("../../", import.meta.url);
const readJson = async (path) => JSON.parse(readFileSync(new URL(path, root), "utf8"));

test("every shell slice matches its source (run npm run game:generate after editing the source)", async () => {
  for (const { path, value } of await expectedShellSlices(readJson)) assert.deepEqual(await readJson(path), value, path);
});

test("each shell slice carries only the keys its reader needs", async () => {
  for (const { path, keys } of SHELL_SLICES) assert.deepEqual(Object.keys(await readJson(path)), keys, path);
});

test("a slice's source must hold every key it copies", async () => {
  const missingKey = async (path) => (path === "content/field-test.json" ? { plan: "p" } : readJson(path));
  await assert.rejects(expectedShellSlices(missingKey), /content\/field-test\.json has no floors, halfFloors, halfFloorShape/);
});
