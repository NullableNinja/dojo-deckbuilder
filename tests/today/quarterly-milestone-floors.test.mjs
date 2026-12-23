// The Quarterly Review's milestones never punish Auto, which plays every review (lead, Dec 22; docs/decisions/daily/
// quarterly-milestones.md). On today's Boss rules, over the measure's seeded reviews (scripts/measure/
// quarterly-milestones.mjs): with no call made, enough reviews reach the first milestone and the first Booster Ticket
// milestone (content/quarterly-review.json milestoneFloors), and no coaching call lowers the share reaching any
// milestone against making no call. Slow tier: it plays about 940 reviews.
import assert from "node:assert/strict";
import test from "node:test";
import { EngineSession } from "../../app/mat/engine-session.ts";
import config from "../../content/quarterly-review.json" with { type: "json" };
import { callPlans, cornerDamages, pairedUpperBound, reachShare } from "../../scripts/measure/quarterly-milestones.mjs";
import { weeklyMilestones } from "../../engine/economy/weekly-milestones.mjs";
import { loadEconomy } from "../../scripts/lib/economy-inputs.mjs";

EngineSession.cardPoolSource = () => null;
EngineSession.careerSource = () => false;
/** Four years of weeks for the reach floors (a 2% floor needs hundreds of reviews); one year for each call's check. */
const FLOOR_WEEKS = 208;
const CALL_WEEKS = 52;
const FLOORS = config.milestoneFloors;
const milestones = weeklyMilestones(loadEconomy().packs.earnRules);
const uncoached = cornerDamages(FLOOR_WEEKS, "uncoached");
const percent = (share) => `${(share * 100).toFixed(1)}%`;

test("with no call made, enough reviews reach the first milestone and the first Booster Ticket", () => {
  const first = reachShare(uncoached, milestones[0].damage);
  assert.ok(first >= FLOORS.firstUncoached, `first milestone (${milestones[0].damage}): ${percent(first)} of reviews, floor ${percent(FLOORS.firstUncoached)}`);
  const ticket = milestones.find((milestone) => milestone["booster-ticket"]);
  assert.ok(ticket, "a milestone pays a Booster Ticket");
  const reached = reachShare(uncoached, ticket.damage);
  assert.ok(reached >= FLOORS.ticketUncoached, `Booster Ticket milestone (${ticket.damage}): ${percent(reached)} of reviews, floor ${percent(FLOORS.ticketUncoached)}`);
});

for (const plan of callPlans()) {
  test(`the call "${plan}" lowers no milestone's share against no call`, () => {
    const called = cornerDamages(CALL_WEEKS, plan);
    const baseline = uncoached.slice(0, called.length);
    for (const milestone of milestones) {
      const bound = pairedUpperBound(baseline, called, milestone.damage);
      assert.ok(bound >= 0, `${milestone.damage} damage: ${percent(reachShare(called, milestone.damage))} with the call against ${percent(reachShare(baseline, milestone.damage))} without (at best ${percent(bound)})`);
    }
  });
}
