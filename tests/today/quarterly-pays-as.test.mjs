// Bosses V3 is economy-neutral for the Quarterly Review (lead, Dec 18; docs/decisions/bosses-v3-quarterly.md): the
// review's match pays as a Quick Duel on any Boss rules (MATCH_EVENTS.weekly.paysAs, read by the mat's receipt), and the
// week's damage milestones are chosen by the attempt's Boss revision (packs.json earnRules.weeklyBoss).
import assert from "node:assert/strict";
import test from "node:test";
import { weeklySetup } from "../../app/today/quarterly-raid.ts";
import { playStretch, reviewDone, startReview } from "../../app/today/quarterly-coaching.ts";
import { matchReceipt } from "../../app/career/career-match.ts";
import { EngineSession } from "../../app/mat/engine-session.ts";
import { withEdition } from "../../app/play/editions.ts";
import { MATCH_EVENTS, eventPaysAs } from "../../app/result/match-events.ts";
import { weeklyMilestones } from "../../engine/economy/weekly-milestones.mjs";
import { loadEconomy } from "../../scripts/lib/economy-inputs.mjs";

EngineSession.cardPoolSource = () => null;
EngineSession.careerSource = () => false;
const WEEK = "2026-W51";
const LEAD = "DDB-CHR-CORE-004";
const table = withEdition({ tempo: true, locations: false, balancedMarket: true, houseRules: [] }, "second-printing");
const economy = loadEconomy();
const earn = economy.packs.earnRules;

/** A finished attempt on the review, the V3 raid (`live`) or today's Quick Duel. */
function finishedAttempt(live) {
  const { fighterId: _lead, opponentId: _manager, edition: _edition, ...dealt } = weeklySetup(WEEK, LEAD, [], "second-printing", live);
  const review = startReview({ ...dealt, table });
  for (let stretch = 0; stretch < 200 && !reviewDone(review); stretch += 1) playStretch(review);
  return review.session;
}

test("the weekly event pays as a Quick Duel, read from the event's own field", () => {
  assert.equal(MATCH_EVENTS.weekly.paysAs, "quick-duel");
  assert.equal(eventPaysAs("weekly"), "quick-duel");
  assert.equal(eventPaysAs("case"), null, "a Boss Blitz Case pays as the Boss fight it is");
  assert.equal(eventPaysAs(undefined), null);
});

test("a V3 raid's receipt files Quick Duel with no Boss stage, watched or taken over", () => {
  const session = finishedAttempt(true);
  assert.equal(session.setup.mode, "dojo-drama", "the raid is played as a Boss fight");
  for (const receipt of [matchReceipt(session, { auto: true }), matchReceipt(session)]) {
    assert.ok(receipt);
    assert.equal(receipt.mode, "quick-duel");
    assert.equal("bossStage" in receipt, false);
    assert.equal(receipt.event, "weekly");
  }
});

test("today's Quick Duel review files as before", () => {
  const receipt = matchReceipt(finishedAttempt(false), { auto: true });
  assert.equal(receipt.mode, "quick-duel");
  assert.equal("bossStage" in receipt, false);
});

test("the week's milestones are chosen by the attempt's Boss revision", () => {
  assert.deepEqual(weeklyMilestones(earn), earn.weeklyBoss.milestones, "no revision: today's table");
  assert.deepEqual(weeklyMilestones(earn, 3), earn.weeklyBoss.milestonesByBossRevision["3"], "Bosses V3: its own table");
  assert.deepEqual(weeklyMilestones(earn, 2), earn.weeklyBoss.milestones, "a revision without a table: today's");
  const fresh = () => economy.newCareer({ profileId: "weekly", createdAt: "2026-12-18T09:00:00Z", rngSeed: 3 });
  const v3First = earn.weeklyBoss.milestonesByBossRevision["3"][0];
  const today = economy.applyWeeklyBoss(fresh(), { week: WEEK, damage: v3First.damage });
  const v3 = economy.applyWeeklyBoss(fresh(), { week: WEEK, damage: v3First.damage, bossRevision: 3 });
  assert.ok(today.payroll.merit > v3.payroll.merit, `${v3First.damage} damage reaches more of today's table than V3's`);
  assert.equal(v3.payroll.merit, v3First.merit, "on V3 it reaches the first milestone only");
  assert.equal(economy.applyWeeklyBoss(fresh(), { week: WEEK, damage: v3First.damage - 1, bossRevision: 3 }).payroll.eligible, false);
});

test("the review shows the table for the Boss rules it deals, and the setup deals the same rules", async () => {
  const { REVIEW_MILESTONES, reviewBossRevision, reviewMilestones } = await import("../../app/today/quarterly-review.ts");
  assert.deepEqual(reviewMilestones(3), earn.weeklyBoss.milestonesByBossRevision["3"], "a paused V3 attempt shows V3's table");
  assert.deepEqual(reviewMilestones(null), earn.weeklyBoss.milestones);
  const { V3_LIVE } = await import("../../app/play/boss-rules-switch.ts");
  assert.equal(reviewBossRevision("second-printing", true), 3);
  assert.equal(reviewBossRevision("second-printing", false), null);
  assert.deepEqual(REVIEW_MILESTONES, weeklyMilestones(earn, reviewBossRevision()), "the shown table follows the switch");
  for (const live of [true, false]) assert.equal(weeklySetup(WEEK, LEAD, [], "second-printing", live).bossRevision ?? null, reviewBossRevision("second-printing", live));
  if (!V3_LIVE) assert.deepEqual(REVIEW_MILESTONES, earn.weeklyBoss.milestones, "while the switch is off, today's table");
});
