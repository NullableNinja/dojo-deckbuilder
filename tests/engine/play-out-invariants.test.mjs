// invariantChecked (engine/bout/play-out.mjs): a played-out bout asserts its invariants after every decision, as
// Game.run does, so a diagnostic runner on playOut still catches a state that breaks mid-bout and comes right again.
import test from "node:test";
import assert from "node:assert/strict";
import { invariantChecked, playOut } from "../../engine/bout/play-out.mjs";
import { computerController } from "../../engine/seat-control.mjs";
import { quickDuel } from "../fixtures/game.mjs";

const SPEC = { level: "student" };

test("playOut with an invariant-checked game asserts after every decision", () => {
  let checks = 0;
  const createGame = () => {
    const game = quickDuel({ seed: 4 });
    const assertInvariants = game.assertInvariants.bind(game);
    game.assertInvariants = (step) => { checks += 1; return assertInvariants(step); };
    return invariantChecked(game);
  };
  const session = playOut({ setup: { seed: 4, humanSeats: [] }, controllers: [computerController(SPEC), computerController(SPEC)], createGame });
  assert.ok(session.over);
  assert.equal(checks, session.decisions.length, "one check per decision");
});

test("a breach mid-bout throws even if the final state is sound", () => {
  const createGame = () => {
    const game = invariantChecked(quickDuel({ seed: 4 }));
    let calls = 0;
    game.assertInvariants = () => { calls += 1; if (calls === 3) throw new Error("breach"); };
    return game;
  };
  assert.throws(() => playOut({ setup: { seed: 4, humanSeats: [] }, controllers: [computerController(SPEC), computerController(SPEC)], createGame }), /breach/);
});
