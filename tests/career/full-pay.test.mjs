// Full pay for Auto (content/packs.json earnRules.fullPay, engine/economy/full-pay.mjs; owner, Dec 22: Auto must not be
// penalized; the lead's decisions, docs/decisions/auto-rewards/auto-full-pay.md). Watched Auto pays as by hand, at any
// speed: Merit, bonuses, Tickets and full level credit. Auto finished unwatched pays hand-rate Merit, with level credit at its everyday weight,
// inside its Timesheet room, and no tickets. Modes bounded by their content always pay in full; the Ladder, Quick Duel
// and Boss Blitz draw a daily allowance of hours of hand play, and past it Auto pays by the base rules, by the minute.
import assert from "node:assert/strict";
import test from "node:test";
import { economy } from "../../app/career/career.ts";
import { timesheetReceipt, mergeTimesheets } from "../../engine/economy/timesheet.mjs";
import { boundedByContent, drawFullPay, FULL_PAY_LEDGER, FULL_PAY_TICKETS_LEDGER, fullPayEarnRules } from "../../engine/economy/full-pay.mjs";
import { fullPayWords } from "../../app/career/full-pay-meter.ts";
import { beforeHandsOn, spendFullPay } from "../helpers/full-pay.mjs";

const earn = economy.packs.earnRules;
const DAY = "2027-03-02";
const fresh = () => economy.newCareer({ profileId: "full-pay", createdAt: "2027-03-01T09:00:00Z", rngSeed: 7 });
let serial = 0;
const bout = (extra = {}) => ({ matchId: `full-pay-${(serial += 1)}`, mode: "quick-duel", table: "vs-bots", result: "win", rounds: 7, difficulty: "certified", promotions: 0, opponents: 1, day: DAY, ...extra });
const ladderReel = (source = "ladder-watched", options = { watchedSeconds: 60, reelSeconds: 60 }) => timesheetReceipt(bout({ event: "field-test", table: "auto-battle", played: {} }), source, options);
const ALL_AUTO = { turns: 10, autoTurns: 10 };

test("the hand-rate rules are each fullPay.rules section over the base one, a table's by its id", () => {
  const full = fullPayEarnRules(earn);
  assert.equal(full.autoPlay.allAutoMeritShare, 1);
  assert.equal(full.autoPlay.ticketsNeedSelfShare, earn.autoPlay.ticketsNeedSelfShare, "a key the rules do not name is kept");
  const autoBattle = full.tables.find((table) => table.id === "auto-battle");
  assert.deepEqual([autoBattle.meritShare, autoBattle.rewards, autoBattle.bonuses, autoBattle.timesheet], [1, "full", true, "ladder-auto"]);
  assert.deepEqual(full.tables.map((table) => table.id), earn.tables.map((table) => table.id));
  assert.equal(full.clearance.weights["paid-time-off"], earn.clearance.weights["paid-time-off"], "Paid Time Off counts as before");
  assert.equal(fullPayEarnRules({ ...earn, fullPay: undefined }), null);
});

test("a Ladder reel you watch pays what fighting it pays, Tickets and level included, at 1x and 2x", () => {
  const byHand = beforeHandsOn(economy.applyMatchResult(fresh(), bout({ event: "field-test" })).payroll);
  for (const options of [{ watchedSeconds: 60, reelSeconds: 60 }, { speed: 2, watchedSeconds: 30, reelSeconds: 60 }]) {
    const watched = economy.applyMatchResult(fresh(), ladderReel("ladder-watched", options)).payroll;
    assert.deepEqual([watched.merit, watched.counted, watched.tickets, watched.stubs], [byHand.merit, byHand.merit, byHand.tickets, byHand.stubs], JSON.stringify(options));
    assert.equal(watched.autoPay, "full");
  }
  const chain = economy.applyMatchResult(fresh(), ladderReel("auto-continue-watched")).payroll;
  assert.deepEqual([chain.merit, chain.tickets], [byHand.merit, byHand.tickets], "auto-continue you watch pays the same");
});

test("Auto you skip pays hand-rate Merit inside its Timesheet room, no tickets, and level credit for the time it took", () => {
  const byHand = beforeHandsOn(economy.applyMatchResult(fresh(), bout()).payroll);
  const skipped = economy.applyMatchResult(fresh(), bout({ control: { ...ALL_AUTO, unwatchedTurns: ALL_AUTO.turns } })).payroll;
  assert.deepEqual([skipped.merit, skipped.tickets + skipped.stubs], [byHand.merit, 0]);
  // Skipping never out-levels playing (lead's option B): the skipped turns count their everyday weight.
  assert.ok(Math.abs(skipped.counted - skipped.merit * earn.clearance.weights.unwatched) <= skipped.lines.length, `${skipped.counted} of ${skipped.merit}`);
  assert.equal(skipped.lines.find((line) => line.id === "timesheet").source, "unwatched", "charged to the unwatched room");
  const ladder = economy.applyMatchResult(fresh(), ladderReel("ladder-auto", {})).payroll;
  assert.equal(ladder.lines.find((line) => line.id === "timesheet").source, "ladder-auto");
  assert.equal(ladder.tickets + ladder.stubs, 0);
});

test("the Ladder, Quick Duel and Boss Blitz draw the day's allowance with Auto's Merit; past it, Auto pays by the minute", () => {
  const allowance = earn.fullPay.dayMerit;
  let state = fresh();
  const first = economy.applyMatchResult(state, ladderReel());
  assert.equal(economy.fullPay(first.state, DAY).used, first.payroll.merit, "a watched reel draws what it paid");
  state = first.state;
  while (!economy.fullPay(state, DAY).spent) state = economy.applyMatchResult(state, ladderReel()).state;
  assert.ok(economy.fullPay(state, DAY).used >= allowance - 1);
  const late = economy.applyMatchResult(state, ladderReel()).payroll;
  const table = earn.tables.find((entry) => entry.id === "auto-battle");
  assert.equal(late.autoPay, "by-the-minute");
  assert.ok(late.merit > 0 && late.merit <= Math.ceil(earn.matchResults.win.merit * table.meritShare), `still earning: ${late.merit}`);
  assert.equal(late.tickets + late.stubs, 0, "without tickets");
  assert.equal(economy.fullPay(state, "2027-03-03").left, allowance, "a new day opens it again");
  const quick = economy.applyMatchResult(spendFullPay(fresh(), DAY), bout({ control: ALL_AUTO })).payroll;
  assert.ok(quick.merit < beforeHandsOn(economy.applyMatchResult(fresh(), bout()).payroll).merit, "Quick Duel's Auto past it: its everyday rate");
  const blitz = economy.applyMatchResult(spendFullPay(fresh(), DAY), bout({ mode: "dojo-drama", bossStage: "final-boss", control: ALL_AUTO })).payroll;
  assert.equal(blitz.autoPay, "by-the-minute");
});

test("modes bounded by their content always pay Auto in full and draw nothing; hand play never draws it", () => {
  for (const event of earn.fullPay.boundedEvents) {
    assert.ok(boundedByContent(earn.fullPay, event));
    const spent = spendFullPay(fresh(), DAY);
    const paid = economy.applyMatchResult(spent, bout({ event, control: ALL_AUTO }));
    const byHand = beforeHandsOn(economy.applyMatchResult(fresh(), bout({ event })).payroll);
    assert.deepEqual([paid.payroll.merit, paid.payroll.tickets], [byHand.merit, byHand.tickets], `${event}: full pay even with the allowance spent`);
    assert.equal(economy.fullPay(paid.state, DAY).used, economy.fullPay(spent, DAY).used, `${event} draws nothing`);
  }
  for (const event of [undefined, "field-test", "case"]) assert.equal(boundedByContent(earn.fullPay, event), false);
  const hand = economy.applyMatchResult(fresh(), bout());
  assert.equal(economy.fullPay(hand.state, DAY).used, 0);
  assert.equal(hand.payroll.autoPay, undefined, "a match played by hand says nothing about Auto's pay");
  const bonus = hand.payroll.lines.find((line) => line.id === "hands-on");
  assert.equal(bonus.merit, Math.round(beforeHandsOn(hand.payroll).merit * earn.handsOn.meritShare), "and pays the Hands-on bonus on top");
});

test("a Ladder run's commendation pays its watched bouts in full, Tickets included; the allowance it draws is two devices' larger", () => {
  const run = (state, extra) => economy.applyFieldTestRun(state, { runId: `run-${(serial += 1)}`, floorsCleared: 7, passed: true, firstPassWithFighter: true, foughtShare: 0, watchedShare: 1, watchedPace: 1, day: DAY, ...extra });
  const byHand = run(fresh(), { foughtShare: 1, watchedShare: 0 }).payroll;
  const watched = run(fresh());
  assert.deepEqual([watched.payroll.merit, watched.payroll.counted, watched.payroll.tickets], [byHand.merit, byHand.merit, byHand.tickets]);
  assert.ok(watched.payroll.tickets > 0);
  const late = run(spendFullPay(fresh(), DAY)).payroll;
  assert.ok(late.merit < byHand.merit && late.tickets === 0, "past the allowance: the auto-battle table's rate, without tickets");
  const other = economy.applyMatchResult(fresh(), ladderReel()).state;
  const merged = mergeTimesheets(watched.state.timesheet, other.timesheet);
  assert.equal(merged.bySource[FULL_PAY_LEDGER], Math.max(watched.state.timesheet.bySource[FULL_PAY_LEDGER], other.timesheet.bySource[FULL_PAY_LEDGER]));
});

test("the meter says the Merit and tickets left positively (lead, Dec 22: honest, never a clock), and once it is used up that Auto is still earning", () => {
  assert.equal(earn.fullPay.dayMerit, 6000);
  assert.equal(earn.fullPay.dayTickets, 2);
  assert.equal(fullPayWords({ allowance: 6000, used: 1830, left: 4170, spent: false, ticketsLeft: 9, ticketsSpent: false }), "Full pay today: 4,170 Merit · 9 tickets left");
  assert.equal(fullPayWords({ allowance: 6000, used: 1830, left: 4170, spent: false, ticketsLeft: 1, ticketsSpent: false }), "Full pay today: 4,170 Merit · 1 ticket left");
  assert.equal(fullPayWords({ allowance: 6000, used: 1830, left: 4170, spent: false, ticketsLeft: 0, ticketsSpent: true }), "Full pay today: 4,170 Merit left");
  assert.equal(fullPayWords({ allowance: 6000, used: 6000, left: 0, spent: true, ticketsLeft: 0, ticketsSpent: true }), "Bonus pay used up for today — still earning Merit.");
  assert.equal(fullPayWords(null), null);
  assert.deepEqual(economy.fullPay(fresh(), DAY), { allowance: 6000, used: 0, left: 6000, spent: false, ticketsLeft: earn.fullPay.dayTickets, ticketsSpent: false });
});

test("Auto's tickets in the Ladder, Quick Duel and Boss Blitz draw a daily allowance of their own; past it, Merit and level go on in full", () => {
  const stubRate = earn.currencies.find((currency) => currency.id === "ticket-stub").exchangeRate;
  let state = fresh();
  let worth = 0;
  while (!economy.fullPay(state, DAY).ticketsSpent) {
    const paid = economy.applyMatchResult(state, ladderReel());
    state = paid.state; worth += paid.payroll.tickets + paid.payroll.stubs / stubRate;
  }
  assert.ok(worth >= earn.fullPay.dayTickets - 1e-9 && worth < earn.fullPay.dayTickets + 2, `about the day's tickets: ${worth}`);
  assert.equal(state.timesheet.bySource[FULL_PAY_TICKETS_LEDGER] >= earn.fullPay.dayTickets * stubRate, true);
  const late = economy.applyMatchResult(state, ladderReel()).payroll;
  const byHand = beforeHandsOn(economy.applyMatchResult(fresh(), bout({ event: "field-test" })).payroll);
  assert.equal(late.autoPay, "full", "the Merit allowance is not spent yet");
  assert.equal(late.tickets + late.stubs, 0, "past the tickets' allowance, a watched reel pays none");
  assert.equal(late.counted, late.merit, "its Merit still counts in full");
  // Past it, turns you play yourself still earn their tickets; the bounded modes pay theirs as always.
  const spentTickets = drawFullPay(economy.timesheetRules, fresh(), DAY, earn.fullPay.dayTickets * stubRate, FULL_PAY_TICKETS_LEDGER);
  assert.ok(economy.applyMatchResult(spentTickets, bout({ control: { turns: 10, autoTurns: 4 } })).payroll.tickets > 0, "six of ten turns yours");
  assert.equal(economy.applyMatchResult(spentTickets, bout({ control: { turns: 10, autoTurns: 10 } })).payroll.tickets, 0);
  assert.equal(economy.applyMatchResult(spentTickets, bout({ event: "daily", control: { turns: 10, autoTurns: 10 } })).payroll.tickets, byHand.tickets);
  assert.equal(economy.fullPay(state, "2027-03-03").ticketsLeft, earn.fullPay.dayTickets, "a new day opens it again");
});

test("the mat's running estimate follows the payroll's routing: full in bounded modes and on full pay, the base share past it (Codex on #544)", async () => {
  const { autoMeritShareNow } = await import("../../app/career/full-pay-meter.ts");
  const open = economy.fullPay(fresh(), DAY);
  const spent = economy.fullPay(spendFullPay(fresh(), DAY), DAY);
  assert.equal(autoMeritShareNow(undefined, open), 1, "Quick Duel on full pay");
  assert.equal(autoMeritShareNow(undefined, spent), earn.autoPlay.allAutoMeritShare, "past it, the everyday rate, as the payroll pays");
  assert.equal(autoMeritShareNow("field-test", spent), earn.autoPlay.allAutoMeritShare);
  assert.equal(autoMeritShareNow("daily", spent), 1, "a bounded mode always pays Auto in full");
  const paid = economy.applyMatchResult(spendFullPay(fresh(), DAY), bout({ control: ALL_AUTO })).payroll;
  assert.equal(paid.lines.find((line) => line.id === "auto-share").rate, autoMeritShareNow(undefined, spent), "the estimate matches the payroll");
});

// Code review of #544: the allowance is drawn by what Auto earned, never by the bonuses only hand play earns.
test("a bout half on Auto draws the allowance on its own pay at the Auto share, never on its Hands-on or Paid Time Off bonus", () => {
  const halfAuto = { turns: 8, autoTurns: 4 };
  const bonusOf = (payroll, id) => payroll.lines.find((line) => line.id === id) ?? { merit: 0, tickets: 0, stubs: 0 };
  const stubRate = earn.currencies.find((currency) => currency.id === "ticket-stub").exchangeRate;
  for (const away of [0, 24]) {
    const start = away ? economy.applyPaidTimeOffHours(fresh(), away).state : fresh();
    const { state, payroll } = economy.applyMatchResult(start, bout({ control: halfAuto }));
    const handOnly = ["hands-on", "paid-time-off"].map((id) => bonusOf(payroll, id));
    assert.ok(handOnly[0].merit > 0, "4 of 8 turns by hand: a Hands-on bonus");
    if (away) assert.ok(handOnly[1].merit > 0, "and, after time away, a Paid Time Off bonus");
    const own = { merit: payroll.merit - handOnly[0].merit - handOnly[1].merit, worth: (payroll.tickets * stubRate + payroll.stubs) - handOnly.reduce((sum, line) => sum + line.tickets * stubRate + line.stubs, 0) };
    assert.equal(economy.fullPay(state, DAY).used, Math.round(own.merit * 0.5), `${away} h away: half the bout's own Merit`);
    assert.equal(state.timesheet.bySource[FULL_PAY_TICKETS_LEDGER] ?? 0, Math.round(own.worth * 0.5), `${away} h away: half its own tickets' worth`);
  }
});

test("the meter and the payout agree on tickets: while any of the day's tickets are left, it says so and Auto still pays them", () => {
  const stubRate = earn.currencies.find((currency) => currency.id === "ticket-stub").exchangeRate;
  const oneStubLeft = drawFullPay(economy.timesheetRules, fresh(), DAY, earn.fullPay.dayTickets * stubRate - 1, FULL_PAY_TICKETS_LEDGER);
  const status = economy.fullPay(oneStubLeft, DAY);
  assert.deepEqual([status.ticketsLeft, status.ticketsSpent], [1, false]);
  assert.match(fullPayWords(status), /· 1 ticket left$/);
  const paid = economy.applyMatchResult(oneStubLeft, bout({ control: ALL_AUTO }));
  assert.ok(paid.payroll.tickets + paid.payroll.stubs > 0, "the meter's last ticket pays");
  const after = economy.fullPay(paid.state, DAY);
  assert.deepEqual([after.ticketsLeft, after.ticketsSpent], [0, true]);
  assert.equal(economy.applyMatchResult(paid.state, bout({ control: ALL_AUTO })).payroll.tickets, 0, "and once the meter says none, none pays");
});
