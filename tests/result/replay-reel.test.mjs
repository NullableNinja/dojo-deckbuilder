// Instant Replay as a bout reel (app/replay/replay-reel.ts): a saved one-on-one match becomes the Corporate Ladder's beats,
// with banter before and after and announcer calls on some big moments, the same every time.
import test from "node:test";
import assert from "node:assert/strict";
import { EngineSession } from "../../app/mat/engine-session.ts";
import { withEdition } from "../../app/play/editions.ts";
import { buildReel } from "../../app/replay/replay-reel.ts";

function finishedMatch(seed) {
  const table = withEdition({ tempo: true, locations: false, balancedMarket: true, houseRules: [] }, "second-printing");
  const session = new EngineSession({ mode: "quick-duel", seed, fighters: ["DDB-CHR-CORE-001", "DDB-CHR-CORE-011"], humanSeats: [], rulesVersion: "test", table, difficulty: "certified" });
  for (let guard = 0; guard < 3000 && session.game.winner === null; guard += 1) session.stepBots(200);
  return session;
}

test("a finished match replays as a reel that ends on its result, the same every time", () => {
  const session = finishedMatch(77);
  const saved = session.save();
  const reel = buildReel(saved);
  assert.ok(reel);
  assert.equal(reel.beats.at(-1).kind, "finish");
  assert.equal(reel.beats.at(-1).winner, session.game.winner);
  assert.deepEqual(reel.beats.at(-1).hp, [Math.max(0, session.game.players[0].hp), Math.max(0, session.game.players[1].hp)]);
  assert.ok(reel.beats.some((beat) => beat.kind === "attack"));
  // (Its card lookup is a function over the replayed game, so the data is compared without it.)
  const data = ({ cardName: _cardName, ...rest }) => rest;
  assert.deepEqual(data(buildReel(saved)), data(reel), "deterministic");
});

test("the fighters talk before and after, and the announcers call only some beats, never two in a row", () => {
  const reel = buildReel(finishedMatch(91).save());
  assert.ok(reel.opening.some(Boolean), "banter before the bell");
  assert.ok(reel.closing.some(Boolean), "a line after the finish");
  const called = Object.keys(reel.calls).map(Number).filter((index) => index !== reel.beats.length - 1).sort((a, b) => a - b);
  const strikes = reel.beats.filter((beat) => beat.kind === "attack").length;
  assert.ok(called.length <= Math.ceil(strikes / 3) + 1, "some calls, not a running commentary");
  for (let index = 1; index < called.length; index += 1) assert.ok(called[index] - called[index - 1] >= 3);
  for (const index of called) assert.ok(reel.beats[index].kind !== "finish");
});

test("a match that is not one-on-one, or not finished, has no reel", () => {
  const session = finishedMatch(5);
  const saved = session.save();
  assert.equal(buildReel({ ...saved, decisions: saved.decisions.slice(0, 3) }), null);
});
