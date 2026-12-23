// Story Mode always pays its Merit (owner, Dec 12: "does the story mode not award any merit with auto on? ... If so we
// should remove that"). Story Mode's event kinds are exempt from the Timesheet (content/packs.json
// earnRules.timesheet.exempt): a Story bout handed to Auto, watched or quick-filed pays and never touches the daily
// allowance, while decision 268's Clearance weighting still decides how much of it moves the level. Quick Duel and the
// Ladder stay charged and capped (decisions 263 and 268).
import assert from "node:assert/strict";
import test from "node:test";
import { timesheetExempt, validateTimesheetRules } from "../../engine/economy/timesheet.mjs";
import { createCareerStore, economy } from "../../app/career/career.ts";
import { beforeHandsOn, spendFullPay } from "../helpers/full-pay.mjs";
import { timesheetExemptWords } from "../../app/career/timesheet-words.ts";
import { storyReceipt, playSagaBout, playToEnd, quickFileSagaBout, sagaBoutSession } from "../../app/story/story-bout-play.ts";
import { payNote, payStoryAuto } from "../../app/story/story-pay.ts";
import { withEdition } from "../../app/play/editions.ts";

const packs = economy.packs;
const rules = packs.earnRules.timesheet;
const DAY = "2027-03-02";
const fresh = () => economy.newCareer({ profileId: "story-merit", createdAt: "2027-03-01T09:00:00Z", rngSeed: 7 });
let ids = 0;
const receipt = (overrides = {}) => ({ matchId: `m-${(ids += 1)}`, mode: "quick-duel", table: "vs-bots", result: "win", rounds: 7, difficulty: "certified", promotions: 1, opponents: 1, day: DAY, ...overrides });
const ALL_AUTO_UNWATCHED = { turns: 10, autoTurns: 10, unwatchedTurns: 10 };
const ALL_AUTO_WATCHED = { turns: 10, autoTurns: 10 };
const used = (state) => economy.timesheet(state, DAY).used;
/** A career whose Timesheet rooms are already full today: the Ladder's and the one for Auto turns skipped on the mat. */
function fullTimesheet() {
  let state = fresh();
  const full = (source) => economy.timesheet(state, DAY, source).full;
  for (let index = 0; index < 600 && !full("ladder-auto"); index += 1) state = economy.applyMatchResult(state, receipt({ table: "auto-battle" })).state;
  for (let index = 0; index < 600 && !full("unwatched"); index += 1) state = economy.applyMatchResult(state, receipt({ control: ALL_AUTO_UNWATCHED })).state;
  assert.ok(full("ladder-auto") && full("unwatched"));
  return state;
}

test("the exemption is data: Story Mode's event kinds, with the payroll's own words", () => {
  assert.deepEqual(validateTimesheetRules(rules), []);
  assert.deepEqual(rules.exempt.events, ["story", "story-mode", "saga"]);
  assert.equal(timesheetExemptWords(), "Story Mode: not counted against your daily Timesheet");
  for (const kind of rules.exempt.events) assert.equal(timesheetExempt(rules, kind), true);
  for (const kind of [undefined, "field-test", "daily", "case", "contract"]) assert.equal(timesheetExempt(rules, kind), false);
  assert.ok(validateTimesheetRules({ ...rules, exempt: { label: "x", events: "story" } }).length, "events must be a list");
  assert.ok(validateTimesheetRules({ ...rules, exempt: { events: ["story"] } }).length, "a label is required");
});

test("a Story bout handed wholly to Auto and skipped pays its Merit and leaves the Timesheet untouched", () => {
  for (const event of rules.exempt.events) {
    const state = fresh();
    const { state: after, payroll } = economy.applyMatchResult(state, receipt({ event, control: ALL_AUTO_UNWATCHED }));
    assert.ok(payroll.merit > 0, `${event} pays Merit`);
    assert.equal(used(after), 0, `${event} charges nothing`);
    assert.deepEqual(after.timesheet ?? null, state.timesheet ?? null, "the ledger is not written");
    assert.ok(!payroll.lines.some((line) => line.id === "timesheet"));
    assert.deepEqual(payroll.lines.find((line) => line.id === "timesheet-exempt"), { id: "timesheet-exempt", merit: 0, tickets: 0, stubs: 0, source: "unwatched", asked: payroll.merit });
    // Owner, Dec 22 (earnRules.autoPlay.handRateEvents, earnRules.fullPay): a skipped fight pays exactly what playing it
    // pays; only its level credit counts the time spent watching (lead's option B), so the skip button never out-levels
    // playing, full pay or not.
    const byHand = beforeHandsOn(economy.applyMatchResult(fresh(), receipt({ event })).payroll);
    assert.equal(payroll.merit, byHand.merit, `${event}: the same Merit as by hand`);
    assert.equal(payroll.tickets, byHand.tickets, `${event}: the same Tickets as by hand`);
    assert.equal(payroll.stubs, byHand.stubs);
    assert.ok(payroll.counted > 0 && payroll.counted < payroll.merit, "its level credit counts the time spent watching, but not zero");
    assert.equal(payroll.counted + payroll.meritOnly, payroll.merit, "the rest is Spare Merit");
  }
});

test("Story pays in full even when the Timesheet is already full; Quick Duel and the Ladder stay capped", () => {
  const full = fullTimesheet();
  const story = economy.applyMatchResult(full, receipt({ event: "saga", control: ALL_AUTO_UNWATCHED }));
  const quick = economy.applyMatchResult(full, receipt({ control: ALL_AUTO_UNWATCHED }));
  const ladder = economy.applyMatchResult(full, receipt({ table: "auto-battle" }));
  const continued = economy.applyMatchResult(full, receipt({ event: "field-test", control: ALL_AUTO_UNWATCHED }));
  assert.ok(story.payroll.merit > 0, "Story is never capped");
  assert.equal(used(story.state), used(full));
  assert.equal(quick.payroll.merit, 0, "Quick Duel unattended is still capped");
  assert.ok(quick.payroll.lines.find((line) => line.id === "timesheet").short > 0);
  assert.equal(ladder.payroll.merit, 0, "the Ladder's auto-battle is still capped");
  assert.equal(continued.payroll.merit, 0, "a Ladder bout skipped on the mat is still capped");
  // The same Story bout costs a fresh day nothing, so it leaves the whole allowance for everything else.
  const fresher = economy.applyMatchResult(fresh(), receipt({ event: "story-mode", control: ALL_AUTO_UNWATCHED })).state;
  assert.equal(economy.timesheet(fresher, DAY).leftToday, rules.dailyMerit);
});

test("a Story bout watched on Auto pays and counts exactly as by hand, keeps Story's effort bonus and adds no exempt line", () => {
  const watched = economy.applyMatchResult(fresh(), receipt({ event: "story-mode", control: ALL_AUTO_WATCHED })).payroll;
  const watchedQuick = economy.applyMatchResult(fresh(), receipt({ control: ALL_AUTO_WATCHED })).payroll;
  const hand = beforeHandsOn(economy.applyMatchResult(fresh(), receipt({ event: "story-mode" })).payroll);
  const effort = watched.lines.find((line) => line.id === "effort");
  assert.ok(effort?.merit > 0, "watched Auto keeps Story's effort bonus (owner, Dec 13)");
  assert.deepEqual({ merit: watched.merit, counted: watched.counted, tickets: watched.tickets, stubs: watched.stubs }, { merit: hand.merit, counted: hand.counted, tickets: hand.tickets, stubs: hand.stubs }, "owner, Dec 22: Story's Auto pays as by hand");
  const handQuick = beforeHandsOn(economy.applyMatchResult(fresh(), receipt({})).payroll);
  assert.equal(watchedQuick.merit, handQuick.merit, "Quick Duel's watched Auto pays as by hand on full pay too");
  const lateQuick = economy.applyMatchResult(spendFullPay(fresh(), DAY), receipt({ control: ALL_AUTO_WATCHED })).payroll;
  assert.ok(lateQuick.merit < handQuick.merit, "past the day's full pay, Quick Duel's Auto pays its everyday rate");
  assert.ok(!watched.lines.some((line) => line.id.startsWith("timesheet")));
  assert.equal(hand.counted, hand.merit, "hand play counts in full");
  assert.ok(!hand.lines.some((line) => line.id.startsWith("timesheet")));
});

// ---------- Story Mode v2: Watch and Quick-file (on the Second Printing table the chapters deal) ----------

const TABLE = withEdition({ tempo: true, locations: false, balancedMarket: true, houseRules: [] }, "second-printing");
const BOUT = { protagonistId: "DDB-CHR-CORE-001", opponentId: "DDB-CHR-CORE-006", difficulty: "student", seed: 9, seats: [{ hp: 25, maxHp: 25 }, { hp: 14, maxHp: 14 }] };

test("Story v2 Quick-file and Watch file a receipt: all Auto, unwatched or watched, under Story Mode's event kind", () => {
  const quick = quickFileSagaBout(BOUT, TABLE);
  assert.deepEqual({ won: quick.won, hpAfter: quick.hpAfter, opponentHpAfter: quick.opponentHpAfter }, playSagaBout(BOUT, TABLE), "the result is the same bout the odds measure");
  assert.equal(quick.receipt.event, "saga");
  assert.equal(quick.receipt.table, "vs-bots");
  assert.equal(quick.receipt.control.autoTurns, quick.receipt.control.turns);
  assert.equal(quick.receipt.control.unwatchedTurns, quick.receipt.control.turns);
  assert.deepEqual(quickFileSagaBout(BOUT, TABLE), quick, "deterministic");
  const { session, game } = sagaBoutSession(BOUT, TABLE, { kind: "saga", id: "watch" });
  playToEnd(session, game);
  const watched = storyReceipt(session);
  assert.equal(watched.control.unwatchedTurns, undefined);
  assert.equal(watched.matchId, quick.receipt.matchId, "one bout, one id: it never pays twice");
});

test("Story v2 Quick-file and Watch pay Merit, leave the Timesheet untouched, and pay once", () => {
  let state = fresh();
  const store = { fileResult(entry) { const result = economy.applyMatchResult(state, { ...entry, day: DAY, at: `${DAY}T10:00:00Z` }); state = result.state; return result.payroll; } };
  const { receipt: quick } = quickFileSagaBout(BOUT, TABLE);
  const paid = payStoryAuto(quick, store);
  assert.ok(paid.merit > 0, "Quick-file pays");
  assert.equal(used(state), 0, "and charges nothing");
  assert.equal(payNote(paid), `+${paid.merit} Merit · Story Mode: not counted against your daily Timesheet`);
  assert.equal(payStoryAuto(quick, store).reason, "already-paid", "a result filed twice pays once");
  const { session, game } = sagaBoutSession({ ...BOUT, seed: 10 }, TABLE);
  playToEnd(session, game);
  const watched = payStoryAuto(storyReceipt(session), store);
  assert.ok(watched.merit > 0, "Watch pays");
  assert.equal(used(state), 0);
  assert.equal(payNote(watched), `+${watched.merit} Merit`, "watched Auto is never charged, so there is nothing to exempt");
  const noCareer = payStoryAuto(quick, createCareerStore({ storage: () => null }));
  assert.equal(noCareer.eligible, false, "no career, nothing filed: the reward door is the career gate");
  assert.equal(payNote(noCareer), null);
  assert.equal(payStoryAuto(null, store), null, "no receipt, nothing filed");
});
