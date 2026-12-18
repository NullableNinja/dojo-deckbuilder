// The Quarterly Review is economy-neutral on Bosses V3 (lead, Dec 18; docs/decisions/bosses-v3-quarterly.md): a week's
// expected Merit (the attempt's match pay and its damage milestones) stays within ±10% of today's, measured over the
// same 40 seeded weeks as the decision (scripts/measure/bosses-v3-economy.mjs). When the Regional Manager's agenda is
// retuned, this is the test that says the V3 milestone table needs re-measuring. Slow tier: it plays 240 reviews.
import assert from "node:assert/strict";
import test from "node:test";
import { EngineSession } from "../../app/mat/engine-session.ts";
import { quarterlyRuns, quarterlyWeek } from "../../scripts/measure/bosses-v3-economy.mjs";
import { weeklyMilestones } from "../../engine/economy/weekly-milestones.mjs";
import { loadEconomy } from "../../scripts/lib/economy-inputs.mjs";

EngineSession.cardPoolSource = () => null;
EngineSession.careerSource = () => false;
const WEEKS = 40;
const LIMIT = 0.1;

test("a week of the review pays within ±10% on Bosses V3, milestones and match pay alike", () => {
  const economy = loadEconomy();
  const earn = economy.packs.earnRules;
  const today = quarterlyWeek(economy, quarterlyRuns(WEEKS, false), weeklyMilestones(earn));
  const v3 = quarterlyWeek(economy, quarterlyRuns(WEEKS, true), weeklyMilestones(earn, 3));
  const within = (now, before, what) => assert.ok(Math.abs(now / before - 1) <= LIMIT, `${what}: ${now.toFixed(1)} on V3 against ${before.toFixed(1)} today`);
  within(v3.milestoneMerit, today.milestoneMerit, "milestone Merit a week");
  within(v3.matchMerit + v3.milestoneMerit, today.matchMerit + today.milestoneMerit, "Merit a week, match and milestones");
  assert.ok(v3.milestoneStubs <= today.milestoneStubs * (1 + LIMIT) + 0.01, "Ticket Stubs a week");
  assert.ok(v3.milestoneTickets <= today.milestoneTickets * (1 + LIMIT) + 0.01, "Booster Tickets a week");
});
