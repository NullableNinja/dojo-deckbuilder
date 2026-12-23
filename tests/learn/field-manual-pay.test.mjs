// The Field Manual's pay sentences against the pay itself (content/field-manual.json, app/career/career.ts economy): a
// sentence that names what Auto, watching or playing yourself pays is checked by paying a match, so a retune of
// content/packs.json that makes a sentence false fails here rather than misleading a player (lead's review of #313).
import assert from "node:assert/strict";
import test from "node:test";
import { economy } from "../../app/career/career.ts";
import { FACTS, manualEntry } from "../../app/learn/field-manual.ts";
import { fullPayEarnRules } from "../../engine/economy/full-pay.mjs";
import { beforeHandsOn, spendFullPay } from "../helpers/full-pay.mjs";

const earn = economy.packs.earnRules;
const fresh = () => economy.newCareer({ profileId: "profile-manual", createdAt: "2027-03-01T09:00:00Z", rngSeed: 7 });
const receipt = (overrides) => ({ matchId: `manual-${Math.random()}`, mode: "quick-duel", table: "vs-bots", result: "win", rounds: 7, difficulty: "certified", promotions: 2, opponents: 1, day: "2027-03-02", ...overrides });
const payroll = (overrides) => economy.applyMatchResult(fresh(), receipt(overrides)).payroll;
const total = (pay) => pay.lines.reduce((sum, line) => sum + (line.merit ?? 0), 0);
const effortOf = (pay) => pay.lines.find((line) => line.id === "effort")?.merit ?? 0;
const ALL_AUTO = { turns: 12, autoTurns: 12 };

test("Auto battle: Auto you watch earns a bout's full pay at any speed, hand play adds the Hands-on bonus; skipped, it earns its Merit without tickets", () => {
  const sentence = manualEntry("auto-battle").meaning;
  assert.match(sentence, /Auto you watch earns a bout's full pay, at any speed\./);
  assert.match(sentence, /Turns you play yourself add a Hands-on bonus on top\./);
  assert.match(sentence, new RegExp(`Auto turns you skip still earn their Merit, from their room on the Timesheet\\. They count ${FACTS.skippedShare} toward your level, and earn no tickets or stubs\\.`));
  // A Ladder bout on the mat (event "field-test") pays an effort bonus, so every line is checked.
  const handPaid = payroll({ event: "field-test" });
  const hand = beforeHandsOn(handPaid);
  assert.ok(effortOf(hand) > 0, "the bout pays an effort bonus");
  assert.ok(handPaid.merit > hand.merit, "by hand, the Hands-on bonus is on top");
  for (const speed of [1, 2, 4]) {
    const watched = payroll({ event: "field-test", control: { ...ALL_AUTO, ...(speed > 1 ? { watchedSpeeds: { [speed]: ALL_AUTO.autoTurns } } : {}) } });
    assert.deepEqual([watched.merit, watched.tickets, watched.stubs, watched.counted, effortOf(watched)], [hand.merit, hand.tickets, hand.stubs, hand.counted, effortOf(hand)], `watched at ${speed}x`);
  }
  const skipped = payroll({ event: "field-test", control: { ...ALL_AUTO, unwatchedTurns: ALL_AUTO.turns } });
  assert.deepEqual([skipped.merit, skipped.tickets + skipped.stubs], [hand.merit, 0]);
  assert.ok(skipped.counted < skipped.merit / 2, `skipped, its level credit counts the time it took: ${skipped.counted} of ${skipped.merit}`);
});

test("Auto battle: past the day's full pay, Auto keeps earning Merit and level at its everyday rate, without tickets", () => {
  assert.match(manualEntry("auto-battle").meaning, new RegExp(`Auto's full pay covers ${FACTS.fullPayMerit} Merit and ${FACTS.fullPayTickets} tickets a day\\. After that, Auto keeps earning Merit and level at its everyday rate, without tickets\\.`));
  assert.equal(FACTS.fullPayMerit, earn.fullPay.dayMerit.toLocaleString("en-US"));
  const late = (overrides) => economy.applyMatchResult(spendFullPay(fresh(), "2027-03-02"), receipt(overrides)).payroll;
  const hand = late({ event: "field-test" });
  const watched = late({ event: "field-test", control: ALL_AUTO });
  assert.ok(watched.merit > 0 && watched.merit < hand.merit, `still earning: ${watched.merit} of ${hand.merit}`);
  assert.ok(watched.counted > 0);
  assert.equal(watched.tickets + watched.stubs, 0);
});

test("Auto battle: in Story Mode, Auto earns a bout's full pay, watched or skipped, tickets included", () => {
  assert.match(manualEntry("auto-battle").meaning, /Story Mode, the Daily Bout, the Weekly Incident, the Quarterly Review and the Job Board always pay Auto in full\. In Story Mode, even a skipped bout pays its Merit and tickets\./);
  const hand = beforeHandsOn(payroll({ event: "saga" }));
  const watched = payroll({ event: "saga", control: ALL_AUTO });
  assert.deepEqual([watched.merit, watched.tickets, watched.stubs, watched.counted, effortOf(watched)], [hand.merit, hand.tickets, hand.stubs, hand.counted, effortOf(hand)]);
  const skipped = payroll({ event: "saga", control: { ...ALL_AUTO, unwatchedTurns: ALL_AUTO.turns } });
  assert.deepEqual([skipped.merit, skipped.tickets, skipped.stubs, effortOf(skipped)], [hand.merit, hand.tickets, hand.stubs, effortOf(hand)]);
  assert.ok(skipped.counted < hand.counted / 2, "skipped, its level credit counts the time it took");
});

test("Merit, Merit only and Clearance Level say the level rule in one wording, and the weights make it true", () => {
  const rule = `Turns you play yourself, and Auto you watch at any speed, count in full toward your level. So do sparring and coaching, inside their Timesheet rooms. Skipped Auto counts ${FACTS.skippedShare}, a skipped Ladder reel ${FACTS.skippedReelShare}.`;
  for (const id of ["merit", "merit-only", "clearance-level"]) assert.ok(manualEntry(id).meaning.includes(rule), `${id} says the rule as the others do`);
  const weights = fullPayEarnRules(earn).clearance.weights;
  assert.equal(weights.hand, 1, "playing yourself counts in full");
  for (const speed of Object.keys(fullPayEarnRules(earn).clearance.watchedBySpeed)) assert.equal(fullPayEarnRules(earn).clearance.watchedBySpeed[speed], 1, `watched at ${speed}x counts in full`);
  // Time away counts in full inside its room; skipped Auto counts as it does past full pay, so skipping never
  // out-levels playing (lead's option B).
  assert.deepEqual([weights.offline, weights["quarterly-review"]], [1, 1]);
  for (const source of ["unwatched", "ladder-auto", "auto-continue"]) assert.equal(weights[source], earn.clearance.weights[source], `skipped ${source} counts its everyday weight`);
  assert.deepEqual([FACTS.awayShare, FACTS.skippedShare, FACTS.skippedReelShare], ["100%", `${Math.round(earn.clearance.weights.unwatched * 100)}%`, `${Math.round(earn.clearance.weights["ladder-auto"] * 100)}%`]);
  assert.match(manualEntry("merit").meaning, /almost every finished match/, "not every match is said to pay it");
});

test("the Timesheet, folded into Merit (NM-10), names every room the Timesheet keeps, and Paid Time Off from its rules", () => {
  const meaning = manualEntry("merit").meaning;
  for (const fact of [FACTS.ptoPerHour, FACTS.ptoBank, FACTS.ptoBonus]) assert.ok(meaning.includes(fact), fact);
  assert.equal(FACTS.ptoBonus, `${Math.round(earn.paidTimeOff.bonus * 100)}%`);
  for (const room of [FACTS.timesheetLadder, FACTS.timesheetSkipped, FACTS.timesheetOffline, FACTS.timesheetCoaching]) assert.ok(meaning.includes(room), room);
  assert.equal(Object.values(earn.timesheet.sources).filter((source) => !source.free && source.room !== "ladder").length + 1, 4, "four rooms: the Ladder's shared one and three of their own");
});
