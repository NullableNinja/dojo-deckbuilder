// Take over mid-bout on the Ladder reel (docs/auto-play.md §4; docs/cleanup/autoplay.md M4): the cut lands on the beat
// on screen, the decisions before it stay your agent's, and the mat files the finished bout into the run pro rata.
import test from "node:test";
import assert from "node:assert/strict";
import { autoBattle, takeOverSave } from "../../app/ladder/ladder-bout.ts";
import { newRun } from "../../app/ladder/ladder-run.ts";
import { FIGHTERS as RUN_FIGHTERS } from "../../app/ladder/run-kit.ts";
import { withEdition } from "../../app/play/editions.ts";
import { EngineSession } from "../../app/mat/engine-session.ts";
import { matchReceipt } from "../../app/career/career-match.ts";
import { policyFor } from "../../engine/bout/policy.mjs";
import { pinRoster } from "../fixtures/base-roster.mjs";
import { CAMPAIGN_REEL_RULES, restoreCampaignReelRevision } from "../../app/mat/campaign-reel-save.ts";

// The fixture roster (the base 41), as the other Ladder tests pin it.
pinRoster(RUN_FIGHTERS);
const TABLE = withEdition({ tempo: true, locations: false, balancedMarket: true, houseRules: [] }, "second-printing");
const AT = "2026-12-01T08:00:00Z";

/** Play the rest of a restored bout with a person's stand-in on seat 0 and the computer on seat 1. */
function finishByHand(session) {
  const hand = policyFor({ level: "student" });
  for (let guard = 0; guard < 3000 && !session.over; guard += 1) {
    if (session.waitingOn() === 0) session.botMove(0, hand); else session.stepBots(1);
  }
  return session;
}

test("Take over on the Ladder reel cuts at the beat on screen and keeps the earlier turns Auto", () => {
  for (const seed of [3, 7, 11]) {
    const bout = autoBattle(newRun("DDB-CHR-CORE-001", seed, AT), { table: TABLE, style: "balanced", names: String });
    const beat = bout.reel.beats.filter((candidate) => "at" in candidate)[2];
    const saved = takeOverSave(bout, beat.at);
    assert.deepEqual(saved.setup.event, bout.setup.event, "the result files into the run under the bout's own event");
    assert.equal(saved.setup.rulesVersion, CAMPAIGN_REEL_RULES, "the kept match can resume on the current mat");
    assert.deepEqual(saved.setup.humanSeats, [0]);
    const session = EngineSession.restore(saved);
    assert.ok(session && !session.over, "the cut save restores mid-bout");
    assert.ok(session.game.events.length > beat.at, "the beat on screen has happened");
    assert.deepEqual(session.controllerOf(0), { kind: "person" });
    const before = session.turnSplit(0);
    assert.ok(before.turns > 0 && before.autoTurns === before.turns, "every turn before the cut was your agent's");
    const receipt = matchReceipt(finishByHand(session));
    assert.equal(receipt.event, "field-test");
    assert.ok(receipt.control && receipt.control.autoTurns > 0 && receipt.control.autoTurns < receipt.control.turns, "the mat pays it pro rata");
  }
});

test("legacy campaign reel saves recover the exact tape under their original engine revision", () => {
  const decisions = [{ kind: "action" }];
  for (const [kind, rulesVersion] of [["saga", "saga-bout"], ["field-test", "field-test"], ["ladder-grudge", "field-test"]]) {
    const saved = { setup: { event: { kind }, rulesVersion }, decisions };
    const restored = restoreCampaignReelRevision(saved, "v2.3-r5");
    assert.equal(restored.setup.rulesVersion, "v2.3-r5");
    assert.equal(restored.decisions, decisions);
    assert.equal(restoreCampaignReelRevision(saved, "later-rules"), saved);
  }
  const unrelated = { setup: { event: { kind: "daily" }, rulesVersion: "field-test" }, decisions };
  assert.equal(restoreCampaignReelRevision(unrelated, "v2.3-r5"), unrelated);
});

test("recording the tape leaves the bout unchanged", () => {
  const run = newRun("DDB-CHR-CORE-001", 5, AT);
  const a = autoBattle(run, { table: TABLE, style: "balanced", names: String });
  assert.equal(a.tape.records.length, a.session.decisions.length, "one record per decision");
  assert.deepEqual(a.session.save().decisions, autoBattle(run, { table: TABLE, style: "balanced", names: String }).session.save().decisions);
});
