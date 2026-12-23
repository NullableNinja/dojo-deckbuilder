// Shard 3 of the Second Printing card trial (tests/helpers/card-trials.mjs): its wired cards each played in seeded full
// matches that must finish legally. A shard of its own so the slow tier plays the trial's shards side by side.
import test from "node:test";
import assert from "node:assert/strict";
import { shardFailures, TRIAL_SHARDS } from "../helpers/card-trials.mjs";

test(`every Second Printing card that runs is played in real matches that finish legally (shard 3 of ${TRIAL_SHARDS})`, () => {
  assert.deepEqual(shardFailures(3), []);
});
