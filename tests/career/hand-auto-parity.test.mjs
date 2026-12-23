// Hand and Auto level alike (lead, Dec 22: playing by hand is never the slow way, and watching Auto is never
// second-class; docs/decisions/auto-rewards/auto-full-pay.md AFP-7). Through the real economy and the fitted player
// (scripts/measure/progression-measure.mjs, 60 minutes a day with time away): every turn by hand, with its Hands-on
// bonus (earnRules.handsOn), against every turn on Auto watched at the default 2x, on full pay (earnRules.fullPay),
// and each against the typical player the track is fitted to. Hours to Level 30, and Booster Tickets after a week,
// must stay within 0.85 to 1.15 of each other, so later tuning cannot drift either way apart.
import assert from "node:assert/strict";
import test from "node:test";
import { economy } from "../../app/career/career.ts";
import { FIT_AWAY, simulate, typicalHoursToLevels } from "../../scripts/measure/progression-measure.mjs";

const WAYS = { hand: "none", typical: null, auto: "all" };
const levelThirty = (auto) => typicalHoursToLevels(economy, { away: FIT_AWAY, auto, horizon: 220 }).find((entry) => entry.level === 30).hours;
const weekTickets = (auto) => simulate(economy, { hours: 7, seed: 7, away: FIT_AWAY, auto }).state.wallet["booster-ticket"] ?? 0;
const within = (ratio) => ratio >= 0.85 && ratio <= 1.15;

test("by hand and on Auto watched at 2x, Level 30 and a week's Tickets stay within 15% of each other and of typical play", () => {
  const hours = Object.fromEntries(Object.entries(WAYS).map(([way, auto]) => [way, levelThirty(auto)]));
  const tickets = Object.fromEntries(Object.entries(WAYS).map(([way, auto]) => [way, weekTickets(auto)]));
  const said = JSON.stringify({ hours, tickets });
  assert.ok(Object.values(hours).every((value) => value !== null), `every way reaches Level 30: ${said}`);
  assert.ok(within(hours.auto / hours.hand), `Auto/hand hours: ${said}`);
  assert.ok(within(tickets.auto / tickets.hand), `Auto/hand tickets: ${said}`);
  for (const way of ["hand", "auto"]) {
    assert.ok(within(hours[way] / hours.typical), `${way}/typical hours: ${said}`);
    assert.ok(within(tickets[way] / tickets.typical), `${way}/typical tickets: ${said}`);
  }
  assert.ok(Math.abs(hours.typical - 50) <= 2.5, `the typical player reaches Level 30 near the owner's 50 hours: ${said}`);
});
