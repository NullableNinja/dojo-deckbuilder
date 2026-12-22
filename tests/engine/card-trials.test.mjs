// Every Second Printing card the engine runs must pass its trial: played in seeded full matches that finish legally
// (engine/card-trials.mjs; the full report is `npm run cards:trial`, content/editions/second-printing/TRIALS.md). The
// trial itself is slow, so it is split across card-trials-shard-<n>.test.mjs; this file checks the split.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { timingWindows } from "../../engine/game.mjs";
import { shardCards, TRIAL_SHARDS, wiredCards } from "../helpers/card-trials.mjs";

test("a Second Printing card's printed timing opens the windows it names", () => {
  assert.deepEqual(timingWindows("Ascend"), ["Ascend"]);
  assert.deepEqual(timingWindows("Yell or Reaction to a strike targeting your fighter"), ["Yell", "incoming-attack"]);
  assert.deepEqual(timingWindows("Anytime"), ["Yell", "Ascend", "incoming-attack"]);
});

test("the trial's shards hold every wired card exactly once, and each shard has its test file", () => {
  const wired = wiredCards().map((entry) => entry.catalogId);
  assert.ok(wired.length >= 43, `${wired.length} wired cards`);
  const shards = Array.from({ length: TRIAL_SHARDS }, (_, index) => shardCards(index + 1).map((entry) => entry.catalogId));
  assert.deepEqual(shards.flat().sort(), [...wired].sort());
  for (let shard = 1; shard <= TRIAL_SHARDS; shard += 1) assert.ok(existsSync(new URL(`card-trials-shard-${shard}.test.mjs`, import.meta.url)), `card-trials-shard-${shard}.test.mjs`);
});
