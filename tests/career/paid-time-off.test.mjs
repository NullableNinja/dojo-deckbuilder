// Paid Time Off and the away clock (docs/proposals/progression-plan.md §3.2, milestone M3): whole hours away bank a
// bonus that only hand play spends. The bank fills, caps and never decays; it spends only on hand-played Merit, scaled
// by the share of turns played by hand; nothing unattended touches it; turning the clock back accrues nothing; and a
// clock jumped far forward gains at most one window.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { creditPaidTimeOff, fillHours, mergePaidTimeOff, readPaidTimeOff, spendPaidTimeOff, validatePaidTimeOffRules } from "../../engine/economy/paid-time-off.mjs";
import { accrueAway, emptyAway, HOUR_MS, hoursAway, markPresent, readAway, validateAwayRules } from "../../engine/economy/away.mjs";
import { loadEconomy } from "../../scripts/lib/economy-inputs.mjs";
import { Rng } from "../../engine/rng.mjs";
import { offlineShareWords, paidTimeOffLineWords, paidTimeOffWords } from "../../app/career/timesheet-words.ts";
import { withoutHandsOn } from "../helpers/full-pay.mjs";

const readJson = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const packs = readJson("../../content/packs.json");
const awayRules = readJson("../../content/away.json");
const rules = packs.earnRules.paidTimeOff;
// Paid Time Off on its own, before the Hands-on bonus (earnRules.handsOn), which a hand-played bout also pays.
const economy = loadEconomy({ packs: withoutHandsOn(packs), stamps: null });
const fresh = () => economy.newCareer({ profileId: "pto", createdAt: "2026-12-11T09:00:00Z", rngSeed: 7 });
const DAY = "2026-12-11";
const NOW = Date.UTC(2026, 11, 11, 9);
const bout = (id, extra = {}) => ({ matchId: `pto:${id}`, mode: "quick-duel", table: "vs-bots", result: "win", rounds: 6, difficulty: "certified", promotions: 0, opponents: 1, day: DAY, at: `${DAY}T10:00:00Z`, ...extra });
const banked = (hours) => economy.applyPaidTimeOffHours(fresh(), hours).state;
const ptoLine = (payroll) => payroll.lines.find((line) => line.id === "paid-time-off");

test("the rules are data: 10 an hour, a 720 bank (three days), +50% on hand-played Merit", () => {
  assert.deepEqual(validatePaidTimeOffRules(rules), []);
  assert.deepEqual({ perHour: rules.perHour, bank: rules.bank, bonus: rules.bonus }, { perHour: 10, bank: 720, bonus: 0.5 });
  assert.equal(fillHours(rules), 72);
  assert.ok(validatePaidTimeOffRules({ perHour: 10, bank: 720, bonus: 2 }).length);
  assert.deepEqual(validateAwayRules(awayRules), []);
  assert.deepEqual({ hoursPerReport: awayRules.hoursPerReport, maxReports: awayRules.maxReports }, { hoursPerReport: 1, maxReports: 24 });
});

test("the bank fills by whole hours, caps at 720 and never goes past it", () => {
  assert.deepEqual(creditPaidTimeOff(undefined, rules, 5), { pto: { bank: 50 }, credited: 50 });
  assert.deepEqual(creditPaidTimeOff({ bank: 700 }, rules, 5), { pto: { bank: 720 }, credited: 20 });
  assert.deepEqual(creditPaidTimeOff({ bank: 720 }, rules, 100), { pto: { bank: 720 }, credited: 0 });
  assert.equal(economy.paidTimeOff(banked(1000)).bank, 720);
  assert.equal(economy.paidTimeOff(fresh()).bank, 0, "a career from before Paid Time Off has nothing banked");
  assert.deepEqual(readPaidTimeOff({ bank: -4 }), { bank: 0 });
});

test("a hand-played match draws +50% of its Merit from the bank, and stops when the bank is spent", () => {
  const plain = economy.applyMatchResult(fresh(), bout("plain")).payroll;
  const state = banked(6); // 60 banked
  const first = economy.applyMatchResult(state, bout("first"));
  const line = ptoLine(first.payroll);
  const matchMerit = plain.merit;
  assert.equal(line.merit, Math.min(60, Math.round(matchMerit * 0.5)));
  assert.equal(first.payroll.merit, matchMerit + line.merit);
  assert.equal(first.state.pto.bank, 60 - line.merit);
  assert.equal(line.bank, first.state.pto.bank);
  let after = first.state;
  for (let index = 0; index < 5; index += 1) after = economy.applyMatchResult(after, bout(`more-${index}`)).state;
  assert.equal(after.pto.bank, 0);
  const spent = economy.applyMatchResult(after, bout("spent")).payroll;
  assert.equal(ptoLine(spent), undefined, "an empty bank adds no line");
  assert.equal(spent.merit, economy.applyMatchResult({ ...after, pto: undefined }, bout("spent")).payroll.merit);
});

test("Paid Time Off is scaled by the share of turns played by hand: all on Auto draws nothing", () => {
  const state = banked(72);
  const allAuto = economy.applyMatchResult(state, bout("auto", { control: { turns: 8, autoTurns: 8 } })).payroll;
  assert.equal(ptoLine(allAuto), undefined);
  const half = economy.applyMatchResult(state, bout("half", { control: { turns: 8, autoTurns: 4 } })).payroll;
  const halfBase = half.merit - ptoLine(half).merit;
  assert.equal(ptoLine(half).merit, Math.round(halfBase * 0.5 * 0.5));
});

test("nothing unattended spends Paid Time Off: Ladder auto-battle, auto-continue and sparring reports", () => {
  const state = banked(72);
  const ladder = economy.applyMatchResult(state, bout("ladder", { table: "auto-battle" }));
  assert.equal(ptoLine(ladder.payroll), undefined);
  assert.equal(ladder.state.pto.bank, 720);
  for (const source of ["auto-continue", "offline"]) {
    const paid = economy.applyMatchResult(state, bout(source, { table: "auto-battle", timesheet: { source } }));
    assert.equal(ptoLine(paid.payroll), undefined, source);
    assert.equal(paid.state.pto.bank, 720, source);
  }
});

test("Open Dojo and too-short matches pay nothing and keep the bank", () => {
  const state = banked(10);
  const short = economy.applyMatchResult(state, bout("short", { rounds: 1 }));
  assert.equal(short.payroll.eligible, false);
  assert.equal(short.state.pto.bank, 100);
  const open = economy.applyMatchResult(state, bout("open", { table: "open-dojo" }));
  assert.equal(open.state.pto.bank, 100);
});

test("two devices merge to the smaller bank, so merging never mints Paid Time Off", () => {
  assert.deepEqual(mergePaidTimeOff({ bank: 300 }, { bank: 120 }), { bank: 120 });
  assert.deepEqual(mergePaidTimeOff(undefined, { bank: 120 }), { bank: 120 });
  assert.equal(mergePaidTimeOff(undefined, undefined), undefined);
  const merged = economy.mergeCareers(banked(30), banked(12));
  assert.equal(merged.pto.bank, 120);
});

test("spending never draws more than the bank holds, whatever the match paid (property)", () => {
  const rng = new Rng(17);
  for (let step = 0; step < 500; step += 1) {
    const bank = Math.floor(rng.next() * 900);
    const merit = Math.floor(rng.next() * 500);
    const selfShare = rng.next();
    const { pto, spent } = spendPaidTimeOff({ bank }, rules, { merit, selfShare });
    assert.ok(spent >= 0 && spent <= bank && spent <= Math.round(merit * 0.5));
    assert.equal(pto.bank, bank - spent);
  }
});

// ---- The away clock ------------------------------------------------------------------------------------------------

test("the clock counts whole hours away and keeps the part-hour left over", () => {
  assert.deepEqual(hoursAway(null, NOW, 72), { hours: 0, clock: NOW, spare: 0 }, "the first stamp accrues nothing");
  assert.deepEqual(hoursAway(NOW, NOW + 90 * 60_000, 72), { hours: 1, clock: NOW + 90 * 60_000, spare: 30 * 60_000 });
  assert.deepEqual(hoursAway(NOW, NOW + 30 * 60_000, 72, 30 * 60_000), { hours: 1, clock: NOW + 30 * 60_000, spare: 0 });
});

test("90 minutes away, a visit, then 30 more minutes away make two reports: the part-hour survives the visit", () => {
  let record = markPresent(emptyAway(), NOW);
  let gained = accrueAway(record, awayRules, NOW + 90 * 60_000);
  assert.equal(gained.reports, 1);
  // Here for two hours: none of it is time away, and the half-hour already away is kept.
  record = markPresent(gained.record, NOW + 90 * 60_000);
  record = markPresent(record, NOW + 210 * 60_000);
  gained = accrueAway(record, awayRules, NOW + 240 * 60_000);
  assert.equal(gained.reports, 1);
  assert.equal(gained.record.spare, 0);
});

test("a clock moved backwards accrues nothing, and the clock keeps the latest moment seen", () => {
  const record = { ...emptyAway(), clock: NOW };
  const back = accrueAway(record, awayRules, NOW - 30 * HOUR_MS, { ptoHours: fillHours(rules) });
  assert.equal(back.hours, 0);
  assert.equal(back.reports, 0);
  assert.equal(back.ptoHours, 0);
  assert.equal(back.record.clock, NOW);
  assert.equal(markPresent(back.record, NOW - 29 * HOUR_MS).clock, NOW, "being here with the clock set back never moves it back");
  // Setting it right again counts only real time away since the latest moment seen.
  const right = accrueAway(back.record, awayRules, NOW + 2 * HOUR_MS, { ptoHours: fillHours(rules) });
  assert.equal(right.hours, 2);
});

test("exploit: jumping the clock forward and back again pays one window once, not once per cycle", () => {
  let record = markPresent(emptyAway(), NOW);
  let state = fresh();
  let reports = 0;
  for (let cycle = 0; cycle < 5; cycle += 1) {
    const ahead = accrueAway(record, awayRules, NOW + 72 * HOUR_MS, { ptoHours: fillHours(rules) });
    reports += ahead.reports;
    state = economy.applyPaidTimeOffHours(state, ahead.ptoHours).state;
    record = markPresent({ ...ahead.record, pending: 0 }, NOW + 72 * HOUR_MS);
    // Spend the bank by hand, then set the clock back to the real time and play on.
    state = { ...state, pto: { bank: 0 } };
    const back = accrueAway(record, awayRules, NOW + cycle * 60_000, { ptoHours: fillHours(rules) });
    assert.equal(back.hours, 0);
    record = markPresent(back.record, NOW + cycle * 60_000);
  }
  assert.equal(reports, 24, "the first jump earns one window; every later cycle earns nothing");
  assert.equal(economy.paidTimeOff(state).bank, 0, "no Paid Time Off after the first cycle");
  // Real time has to pass the borrowed future before anything accrues again.
  assert.equal(accrueAway(record, awayRules, NOW + 71 * HOUR_MS).hours, 0);
  assert.equal(accrueAway(record, awayRules, NOW + 75 * HOUR_MS).hours, 3);
});

test("a clock set far ahead and corrected is waited out for at most one window", () => {
  const record = markPresent(emptyAway(), NOW + 10 * 365 * 24 * HOUR_MS);
  const corrected = accrueAway(record, awayRules, NOW, { ptoHours: fillHours(rules) });
  assert.equal(corrected.hours, 0);
  assert.equal(corrected.record.clock, NOW + 72 * HOUR_MS);
  assert.equal(accrueAway(corrected.record, awayRules, NOW + 80 * HOUR_MS, { ptoHours: fillHours(rules) }).hours, 8);
});

test("a clock jumped far forward is capped: at most 24 reports and one Paid Time Off window", () => {
  const record = { ...emptyAway(), clock: NOW };
  const jump = accrueAway(record, awayRules, NOW + 365 * 24 * HOUR_MS, { ptoHours: fillHours(rules) });
  assert.equal(jump.reports, 24);
  assert.equal(jump.record.pending, 24);
  assert.equal(jump.ptoHours, 72);
  assert.equal(jump.record.clock, NOW + 365 * 24 * HOUR_MS);
  const again = accrueAway(jump.record, awayRules, NOW + 366 * 24 * HOUR_MS, { ptoHours: fillHours(rules) });
  assert.equal(again.reports, 0, "a full sheet stops filling until it is played");
  assert.equal(economy.paidTimeOff(economy.applyPaidTimeOffHours(fresh(), jump.ptoHours).state).bank, 720);
});

test("one report per whole hour away; time spent here is not time away", () => {
  let record = markPresent(emptyAway(), NOW);
  const back = accrueAway(record, awayRules, NOW + 5 * HOUR_MS + 59 * 60_000);
  assert.equal(back.reports, 5);
  record = markPresent(back.record, NOW + 5 * HOUR_MS + 59 * 60_000);
  record = markPresent(record, NOW + 9 * HOUR_MS);
  assert.equal(accrueAway(record, awayRules, NOW + 9 * HOUR_MS).reports, 0, "three hours here count for nothing");
  assert.equal(accrueAway(record, awayRules, NOW + 9 * HOUR_MS + 60_000).reports, 1, "59 minutes kept from before, one more away");
});

test("property: whatever the clock does, pending reports never pass the cap and Paid Time Off never passes the bank", () => {
  for (let seed = 1; seed <= 40; seed += 1) {
    const rng = new Rng(seed);
    let record = emptyAway();
    let state = fresh();
    let now = NOW;
    for (let step = 0; step < 120; step += 1) {
      const roll = rng.next();
      now += roll < 0.1 ? -Math.floor(rng.next() * 200) * HOUR_MS : roll < 0.2 ? Math.floor(rng.next() * 2000) * HOUR_MS : Math.floor(rng.next() * 5 * HOUR_MS);
      const accrued = accrueAway(record, awayRules, now, { ptoHours: fillHours(rules) });
      record = accrued.record;
      state = economy.applyPaidTimeOffHours(state, accrued.ptoHours).state;
      assert.ok(record.pending <= awayRules.maxReports);
      assert.ok(accrued.ptoHours <= fillHours(rules));
      assert.ok(economy.paidTimeOff(state).bank <= rules.bank);
      if (rng.next() < 0.2) record = { ...record, pending: 0 };
    }
  }
});

test("an away record read from storage is checked field by field", () => {
  assert.deepEqual(readAway(null), emptyAway());
  const edited = readAway({ clock: NOW, spare: 9 * HOUR_MS, pending: 5000, sheet: { id: "p:1", fighterId: "F", count: 9999 } }, awayRules.maxReports);
  assert.equal(edited.sheet.count, awayRules.maxReports, "an edited save cannot ask for thousands of bouts");
  assert.equal(edited.pending, 0);
  assert.ok(edited.spare < HOUR_MS);
  assert.deepEqual(readAway({ clock: "x", pending: -3, sheet: { id: 4 } }), emptyAway());
});

test("payroll and Home words for Paid Time Off", () => {
  assert.equal(paidTimeOffLineWords({ bank: 40 }), "Paid Time Off bonus · 40 left in the bank");
  assert.match(paidTimeOffWords({ bank: 240, cap: 720, bonus: 0.5 }), /^Paid Time Off 240 \/ 720: .*\+50% Merit/);
  assert.match(paidTimeOffWords({ bank: 720, cap: 720, bonus: 0.5 }), /\(full\)/);
});

test("the sheet says what sparring can pay in a day, and plainly why a full day's bouts paid less", () => {
  assert.equal(offlineShareWords({ share: 250, short: 0 }), "Sparring pays up to 250 Merit a day.");
  assert.match(offlineShareWords({ share: 250, short: 734 }), /^Sparring pays up to 250 Merit a day\. That day's share filled up, so the other 734 Merit these bouts earned was not paid\. The next day starts fresh/);
});
