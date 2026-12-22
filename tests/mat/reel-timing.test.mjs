// The reel's rhythm (app/mat/reel-timing.ts, app/mat/impact.ts; lead, Dec 22): a strike holds at least today's attack
// beat and longer as it lands harder, a landed hit adds its freeze on contact, the knockout blow plays slower, and no beat
// is ever shorter than a strike was, so a watched reel still earns its full credit at 1x (0.96 s a beat).
import test from "node:test";
import assert from "node:assert/strict";
import { BEAT_MS } from "../../app/mat/bout-reel.ts";
import { reelBeatMs, reelLandsAtMs, finishingBlow } from "../../app/mat/reel-timing.ts";
import { HIT_STOP_MS, KO_SLOW, impactOf } from "../../app/mat/impact.ts";

const strike = (damage, attacker = 0) => ({ kind: "attack", round: 1, attacker, damage, zone: "Mid", card: "x", reversal: false, blocked: damage === 0, hp: [20, 20], at: 1 });
const finish = { kind: "finish", round: 1, winner: 0, reason: "knockout", hp: [20, 0] };
const maxHp = [20, 20];

test("a hit's size is its share of the target's full HP", () => {
  assert.equal(impactOf(3, 9).heavy, true, "3 of 9 lands heavy");
  assert.equal(impactOf(3, 30).heavy, false, "3 of 30 does not");
  assert.ok(impactOf(8, 20).scale > impactOf(2, 20).scale);
  assert.equal(impactOf(0, 20).scale, 1, "a blocked hit is the smallest");
});

test("no beat is shorter than today's strike; harder hits hold longer; a landed hit adds its freeze", () => {
  for (const damage of [0, 1, 2, 3, 5, 8, 12]) assert.ok(reelBeatMs(strike(damage), undefined, maxHp) >= BEAT_MS.attack, `damage ${damage}`);
  assert.equal(reelBeatMs(strike(0), undefined, maxHp), BEAT_MS.attack, "a block holds today's beat");
  assert.equal(reelBeatMs(strike(1), undefined, maxHp), BEAT_MS.attack + HIT_STOP_MS);
  assert.ok(reelBeatMs(strike(6), undefined, maxHp) > reelBeatMs(strike(2), undefined, maxHp));
  const tick = { kind: "status", round: 1, player: 0, moment: { index: 0, player: 0, kind: "tick", amount: 1 }, hp: [19, 20], at: 2 };
  assert.equal(reelBeatMs(tick, undefined, maxHp), BEAT_MS.attack, "an HP tick holds as long as a strike");
  for (const beat of [strike(0), strike(2), tick]) assert.ok(reelBeatMs(beat, undefined, maxHp) / 1000 >= 0.96, "a watched reel's credit (0.96 s a beat) holds");
});

test("the knockout blow plays slower and lands later", () => {
  assert.equal(finishingBlow(strike(4), finish), true);
  assert.equal(finishingBlow(strike(0), finish), false, "a block never finishes");
  assert.equal(finishingBlow(strike(4), { ...finish, reason: "round-limit" }), false);
  assert.ok(reelBeatMs(strike(4), finish, maxHp) > reelBeatMs(strike(4), undefined, maxHp) * 1.4);
  assert.ok(Math.abs(reelLandsAtMs(strike(4), finish) - reelLandsAtMs(strike(4), undefined) * KO_SLOW) <= 1);
});
