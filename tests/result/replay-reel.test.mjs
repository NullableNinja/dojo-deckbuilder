// Instant Replay as a bout reel (app/replay/replay-reel.ts): a saved one-on-one match becomes the Corporate Ladder's beats,
// with banter before and after and announcer calls on some big moments, the same every time.
import test from "node:test";
import assert from "node:assert/strict";
import { EngineSession } from "../../app/mat/engine-session.ts";
import { reelBeats } from "../../app/mat/bout-reel.ts";
import { withEdition } from "../../app/play/editions.ts";
import { buildReel } from "../../app/replay/replay-reel.ts";
import { buildFrames, replayBookmarks, replayPositions } from "../../app/replay/replay-frames.ts";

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

test("Instant Replay preserves the target and order of the match's status moments", () => {
  const session = finishedMatch(91);
  const moments = session.game.events.flatMap((event, at) => event.type === "arena-effect" ? [[at, event.player, event.kind, event.effect]] : []);
  assert.ok(moments.length > 0);
  const { beats } = buildReel(session.save());
  const statuses = beats.filter((beat) => beat.kind === "status");
  assert.deepEqual(statuses.map((beat) => [beat.at, beat.player, beat.moment.kind, beat.moment.effect]), moments);
});

test("exchange bookmarks and cinematic beats select the same engine decisions", () => {
  const saved = finishedMatch(91).save();
  const { frames } = buildFrames(saved);
  const { beats } = buildReel(saved);
  const bookmarks = replayBookmarks(frames);
  const positions = replayPositions(frames, beats);
  assert.deepEqual(bookmarks[0], { at: 0, label: "Opening" });
  assert.deepEqual(bookmarks.at(-1), { at: saved.decisions.length, label: "Finish" });
  assert.equal(positions.beatAt(0), -1);
  assert.equal(positions.moveAt(-1), 0);
  assert.equal(positions.moveAt(beats.length - 1), saved.decisions.length);
  assert.ok(bookmarks.length > 2);
  for (const { at } of bookmarks.slice(1, -1)) {
    assert.ok(frames[at].events.some((event) => event.type === "attack"));
    assert.equal(positions.moveAt(positions.beatAt(at)), at);
  }
});

test("a status beat only shows HP losses that have already happened within the replay checkpoint", () => {
  const events = [
    { type: "direct-hp-loss", player: 0, amount: 2 },
    { type: "arena-effect", player: 0, kind: "tick", effect: "burn", effectName: "Scorch", amount: 2 },
    { type: "direct-hp-loss", player: 1, amount: 1 },
    { type: "arena-effect", player: 1, kind: "tick", effect: "poison", effectName: "Ink Blot", amount: 1 },
    { type: "arena-effect", player: 1, kind: "tear", effect: "freeze", effectName: "Laminate" },
    { type: "attack", attacker: 0, defender: 1, damage: 4 },
  ];
  const beats = reelBeats({ events, snapshots: [{ events: 6, hp: [18, 15] }], start: [20, 20], winner: null, reason: "", fold: false });
  assert.deepEqual(beats.map((beat) => beat.hp), [[18, 20], [18, 19], [18, 19], [18, 15], [18, 15]]);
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
