// Owner (Dec 12): "I can literally never click on the auto continue". Auto-continue is a standing switch: set before or
// during a hand-started auto-battle, it is honoured at the hand-back point when the bout ends (no report gate), and the
// chain then carries on stop after stop on its own.
import test from "node:test";
import assert from "node:assert/strict";
import { afterAutoBattle, chainStep, startChain } from "../../app/mat/auto-continue.ts";
import { boutSetup, currentStop, FLOORS, newRun, recordBout } from "../../app/ladder/ladder-run.ts";
import { defaultOrders } from "../../app/ladder/ladder-orders.ts";

const FIGHTER = "DDB-CHR-CORE-001";

test("a switch set mid-bout is honoured when the bout ends; off, the report shows as before", () => {
  const run = newRun(FIGHTER, 31, "2026-12-12T10:00:00.000Z");
  // The bout is auto-battled and filed; the player switched Auto-continue on while the reel played.
  let wants = false;
  const next = recordBout(run, { stop: run.stop, won: true, hpAfter: run.hp - 3, opponentId: boutSetup(run).opponentId, auto: true });
  wants = true;
  assert.equal(afterAutoBattle(next, wants, "advanced"), "chain");
  assert.equal(afterAutoBattle(next, false, "advanced"), "report", "off: today's report");
  assert.equal(afterAutoBattle(next, true, "spare"), "report", "a Spare Uniform retry shows its report");
  assert.equal(afterAutoBattle({ status: "lost" }, true, "lost"), "report");
  assert.equal(afterAutoBattle({ status: "won" }, true, "over"), "report");
  // At the hand-back point the chain starts from the run the bout left and moves on with no click.
  let chained = startChain(next, defaultOrders());
  const deps = { timesheetFull: () => false, fight: (r) => ({ won: true, hpAfter: r.hp, opponentId: boutSetup(r).opponentId, text: "bout", merit: null, unpaid: false }) };
  const from = chained.stop;
  for (let step = 0; step < 4 && chained.status === "active"; step += 1) {
    const result = chainStep(chained, { handFloor: FLOORS.length, unpaid: false, ack: null }, deps);
    assert.notEqual(result.step.kind, "stop", `step ${step} at ${currentStop(chained)?.kind} asked nothing`);
    chained = result.run;
  }
  assert.ok(chained.stop > from, "the chain moved the run on by itself");
});
