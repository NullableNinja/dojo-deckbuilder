// The Field Manual's pay sentences against the pay itself (content/field-manual.json, app/career/career.ts economy): a
// sentence that names what Auto, watching or playing yourself pays is checked by paying a match, so a retune of
// content/packs.json that makes a sentence false fails here rather than misleading a player (lead's review of #313).
import assert from "node:assert/strict";
import test from "node:test";
import { economy } from "../../app/career/career.ts";
import { FACTS, manualEntry } from "../../app/learn/field-manual.ts";

const earn = economy.packs.earnRules;
const fresh = () => economy.newCareer({ profileId: "profile-manual", createdAt: "2027-03-01T09:00:00Z", rngSeed: 7 });
const receipt = (overrides) => ({ matchId: `manual-${Math.random()}`, mode: "quick-duel", table: "vs-bots", result: "win", rounds: 7, difficulty: "certified", promotions: 2, opponents: 1, day: "2027-03-02", ...overrides });
const payroll = (overrides) => economy.applyMatchResult(fresh(), receipt(overrides)).payroll;
const total = (pay) => pay.lines.reduce((sum, line) => sum + (line.merit ?? 0), 0);
const effortOf = (pay) => pay.lines.find((line) => line.id === "effort")?.merit ?? 0;
const ALL_AUTO = { turns: 12, autoTurns: 12 };

test("Auto battle: watched Auto pays between the all-Auto share and in full; skipped Auto also loses the effort bonus", () => {
  const sentence = manualEntry("auto-battle").meaning;
  assert.match(sentence, new RegExp(`With Auto you watch, every Merit line pays between ${FACTS.allAutoShare} \\(all Auto\\) and in full`));
  assert.match(sentence, /Auto turns you skip also lose their part of any effort bonus/);
  // A Ladder bout on the mat (event "field-test") pays an effort bonus, so all three ways of playing it differ.
  const hand = payroll({ event: "field-test" });
  const watched = payroll({ event: "field-test", control: ALL_AUTO });
  const skipped = payroll({ event: "field-test", control: { ...ALL_AUTO, unwatchedTurns: ALL_AUTO.turns } });
  assert.ok(effortOf(hand) > 0, "the bout pays an effort bonus");
  for (const line of hand.lines) {
    const auto = watched.lines.find((other) => other.id === line.id)?.merit ?? 0;
    assert.ok(auto <= line.merit && auto >= Math.floor(line.merit * earn.autoPlay.allAutoMeritShare) - 1, `${line.id}: watched Auto pays ${auto} of ${line.merit}`);
  }
  assert.ok(effortOf(skipped) < effortOf(watched), "skipped turns lose their part of the effort bonus");
  assert.equal(effortOf(skipped), Math.round(effortOf(watched) * earn.autoPlay.unwatchedEffortShare));
  assert.ok(total(skipped) < total(watched) && total(watched) < total(hand));
});

test("Auto battle: in Story Mode, Auto pays the same as playing yourself, watched or skipped", () => {
  assert.match(manualEntry("auto-battle").meaning, /In Story Mode, Auto pays the same as playing yourself at any speed, watched or skipped\. Every way pays in full\. Level progress follows your time: an hour of watching levels you as fast as an hour of playing\./);
  const hand = payroll({ event: "saga" });
  for (const control of [ALL_AUTO, { ...ALL_AUTO, unwatchedTurns: ALL_AUTO.turns }]) {
    const auto = payroll({ event: "saga", control });
    assert.deepEqual([auto.merit, auto.tickets, auto.stubs, effortOf(auto)], [hand.merit, hand.tickets, hand.stubs, effortOf(hand)]);
  }
  assert.ok(payroll({ event: "saga", control: { ...ALL_AUTO, unwatchedTurns: ALL_AUTO.turns } }).counted < hand.counted, "a skipped fight's level progress counts the time spent watching");
});

test("Merit, Merit only and Clearance Level say the level rule in one wording, and the weights make it true", () => {
  const rule = `Turns you play yourself, or watch at normal speed, count in full toward your level. Merit earned without you counts up to about ${FACTS.withoutYouShare}.`;
  for (const id of ["merit", "merit-only", "clearance-level"]) assert.ok(manualEntry(id).meaning.includes(rule), `${id} says the rule as the others do`);
  assert.equal(earn.clearance.weights.hand, 1, "playing yourself counts in full");
  assert.equal(earn.clearance.weights.watched, 1, "watched Auto counts in full");
  // "without you" is everything but hand, watched and a free Timesheet source (a Ladder reel watched to its end).
  const without = Object.entries(earn.clearance.weights).filter(([source]) => !["hand", "watched"].includes(source) && !earn.timesheet.sources[source]?.free);
  assert.equal(`${Math.round(Math.max(...without.map(([, weight]) => weight)) * 100)}%`, FACTS.withoutYouShare);
  assert.match(manualEntry("merit").meaning, /almost every finished match/, "not every match is said to pay it");
});

test("the Timesheet, folded into Merit (NM-10), names every room the Timesheet keeps, and Paid Time Off from its rules", () => {
  const meaning = manualEntry("merit").meaning;
  for (const fact of [FACTS.ptoPerHour, FACTS.ptoBank, FACTS.ptoBonus]) assert.ok(meaning.includes(fact), fact);
  assert.equal(FACTS.ptoBonus, `${Math.round(earn.paidTimeOff.bonus * 100)}%`);
  for (const room of [FACTS.timesheetLadder, FACTS.timesheetSkipped, FACTS.timesheetOffline, FACTS.timesheetCoaching]) assert.ok(meaning.includes(room), room);
  assert.equal(Object.values(earn.timesheet.sources).filter((source) => !source.free && source.room !== "ladder").length + 1, 4, "four rooms: the Ladder's shared one and three of their own");
});
