// Taking an offer is a move at an offer stop of a live run (Ladder rules audit, finding 2): a run ends once ("a finished
// run ignores every other mutator") and every fight is fought (passStop refuses a bout). Before this guard, takeOffer
// moved any run on: a lost run at the last boss came back "won", and a fight stop was walked past with no bout filed.
import test from "node:test";
import assert from "node:assert/strict";
import { isFight, newRun, offersFor, STOPS, stopsFor, takeOffer } from "../../engine/ladder/run.mjs";

const FIGHTER = "DDB-CHR-CORE-001";
const at = (kind, seed = 5) => ({ ...newRun(FIGHTER, seed, "2026-12-11T08:00:00Z"), stop: STOPS.findIndex((stop) => stop.kind === kind) });

test("an offer at a live boon is taken and the run moves on", () => {
  const boon = at("boon");
  const taken = takeOffer(boon, offersFor(boon)[0]);
  assert.equal(taken.stop, boon.stop + 1);
});

test("a finished run is never moved on by an offer: a lost run at the last boss stays lost", () => {
  for (let seed = 1; seed <= 40; seed += 1) {
    const run = newRun(FIGHTER, seed, "2026-12-11T08:00:00Z");
    const boon = { ...run, stop: STOPS.findIndex((stop) => stop.kind === "boon") };
    const offer = offersFor(boon)[0];
    const lost = { ...run, stop: stopsFor(run).length - 1, status: "lost" };
    assert.equal(takeOffer(lost, offer), lost, `seed ${seed}`);
    assert.equal(takeOffer({ ...boon, status: "won" }, offer).status, "won");
  }
});

test("an offer never walks past a fight: at every fight stop of a run, takeOffer changes nothing", () => {
  for (let seed = 1; seed <= 20; seed += 1) {
    const run = newRun(FIGHTER, seed, "2026-12-11T08:00:00Z");
    const offer = offersFor({ ...run, stop: STOPS.findIndex((stop) => stop.kind === "boon") })[0];
    stopsFor(run).forEach((stop, index) => {
      if (!isFight(stop.kind)) return;
      const here = { ...run, stop: index };
      assert.equal(takeOffer(here, offer), here, `seed ${seed}, ${stop.kind} at ${index}`);
    });
  }
});
