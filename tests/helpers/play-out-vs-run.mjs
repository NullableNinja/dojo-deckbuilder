// playOut (engine/bout/play-out.mjs) against Game.run: the same seeded Quick Duel, the same judgement on both seats,
// must make the same decisions and end the same way. Shared by the fast sample and the slow 200-seed sweep.
import assert from "node:assert/strict";
import { policyFor } from "../../engine/bout/policy.mjs";
import { playOut, runDecisions, sessionDecisions } from "../../engine/bout/play-out.mjs";
import { computerController } from "../../engine/seat-control.mjs";
import { quickDuel } from "../fixtures/game.mjs";

const SPEC = { level: "student" };

export function assertPlayOutMatchesRun(seed) {
  const raw = quickDuel({ seed });
  raw.run({ policy: policyFor(SPEC) });
  const played = playOut({ setup: { seed, humanSeats: [] }, controllers: [computerController(SPEC), computerController(SPEC)], createGame: () => quickDuel({ seed }) });
  assert.equal(played.game.winner, raw.winner, `seed ${seed}: winner`);
  assert.equal(played.game.round, raw.round, `seed ${seed}: rounds`);
  assert.deepEqual(sessionDecisions(played), runDecisions(raw), `seed ${seed}: decisions`);
}
