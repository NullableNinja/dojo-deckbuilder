// The K.O. poster's highlights (app/replay/match-highlights.ts): read from Instant Replay's reel, every number is what happened.
import test from "node:test";
import assert from "node:assert/strict";
import { EngineSession } from "../../app/mat/engine-session.ts";
import { withEdition } from "../../app/play/editions.ts";
import { buildReel } from "../../app/replay/replay-reel.ts";
import { matchHighlights } from "../../app/replay/match-highlights.ts";

const fighters = [{ name: "Auntie Parry", maxHp: 25 }, { name: "Ink Fist, the Pen", maxHp: 25 }];
const cardName = (id) => `Card ${id}`;
let at = 0;
const hit = (attacker, damage, hp, round, extra = {}) => ({ kind: "attack", round, attacker, damage, zone: "Mid", card: `C${attacker}${round}`, reversal: false, blocked: damage === 0, hp, at: at++, ...extra });
const finish = (winner, hp, round) => ({ kind: "finish", round, winner, reason: "knockout", hp });
const reel = (beats) => ({ beats, start: [25, 25], fighters, cardName });

// Parry falls to 3 while behind, then turns it around and finishes Ink Fist.
const comeback = reel([
  hit(1, 6, [19, 25], 1), hit(1, 8, [11, 25], 2), hit(0, 4, [11, 21], 3), hit(1, 8, [3, 21], 4),
  hit(0, 9, [3, 12], 5), hit(0, 0, [3, 12], 5), hit(0, 7, [3, 5], 6), hit(0, 5, [3, 0], 7), finish(0, [3, 0], 7),
]);

test("a comeback: lowest point while behind, the turn, the finisher, and the stats as dealt", () => {
  const h = matchHighlights(comeback, 0);
  assert.equal(h.winner, 0);
  assert.equal(h.finisher.damage, 5);
  assert.equal(h.biggest.damage, 9);
  assert.deepEqual(h.low, { hp: 3, round: 4, comeback: true });
  assert.equal(h.headline, "Auntie Parry comes back from 3 HP");
  assert.deepEqual(h.stats.damage, [25, 22]);
  assert.deepEqual(h.stats.hits, [4, 3]);
  assert.deepEqual(h.stats.blocks, [0, 1], "Ink Fist blocked Parry's one zero-damage strike");
  assert.equal(h.deck, "Auntie Parry out-hits Ink Fist 25 to 22. Card C07 ends it in round 7.");
});

test("three to five moments in match order, the finish last, each beat at most once", () => {
  const h = matchHighlights(comeback, 0);
  assert.ok(h.moments.length >= 3 && h.moments.length <= 5);
  assert.equal(h.moments.at(-1).kind, "finisher");
  const indexes = h.moments.map((moment) => moment.index);
  assert.deepEqual(indexes, [...indexes].sort((a, b) => a - b));
  assert.equal(new Set(indexes).size, indexes.length);
});

test("low HP is not a comeback when the winner was never behind", () => {
  const close = reel([hit(0, 22, [25, 3], 1), hit(1, 22, [3, 3], 2), hit(0, 3, [3, 0], 3), finish(0, [3, 0], 3)]);
  const h = matchHighlights(close, 0);
  assert.equal(h.low.comeback, false);
  assert.equal(h.headline, "Auntie Parry survives on 3 HP");
});

test("a loss is told from the player's side", () => {
  const h = matchHighlights(comeback, 1);
  assert.equal(h.loser, 1);
  assert.equal(h.headline, "You had Auntie Parry at 3 HP");
  assert.equal(h.deck, "Auntie Parry out-hit you 25 to 22. Card C07 ends it in round 7.");
  const near = reel([hit(0, 22, [25, 3], 1), hit(1, 25, [0, 3], 2), finish(1, [0, 3], 2)]);
  const h2 = matchHighlights(near, 0);
  assert.equal(h2.headline, "You had Ink Fist at 3 HP");
  assert.equal(h2.deck, "Ink Fist out-hit you 25 to 22. Card C12 ends it in round 2.");
});

test("no finish beat, no highlights; a real replayed match is read the same every time", () => {
  assert.equal(matchHighlights(reel([hit(0, 3, [25, 22], 1)])), null);
  const table = withEdition({ tempo: true, locations: true, balancedMarket: true, houseRules: [] }, "second-printing");
  const session = new EngineSession({ mode: "quick-duel", seed: 12, fighters: ["DDB-CHR-CORE-001", "DDB-CHR-CORE-016"], humanSeats: [], rulesVersion: "test", table, difficulty: "certified" });
  for (let guard = 0; guard < 3000 && session.game.winner === null; guard += 1) session.stepBots(200);
  const real = buildReel(session.save());
  const h = matchHighlights(real, 0);
  assert.ok(h);
  assert.equal(h.winner, session.game.winner);
  assert.equal(h.rounds, real.beats.at(-1).round);
  const dealt = real.beats.filter((beat) => beat.kind === "attack").reduce((sum, beat) => sum + beat.damage, 0);
  assert.equal(h.stats.damage[0] + h.stats.damage[1], dealt);
  const { moments: _m, ...again } = matchHighlights(buildReel(session.save()), 0);
  const { moments: _n, ...first } = h;
  assert.deepEqual(JSON.parse(JSON.stringify(again)), JSON.parse(JSON.stringify(first)));
});
