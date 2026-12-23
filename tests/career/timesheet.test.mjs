// The Timesheet (docs/proposals/progression-plan.md §3.4, milestone M2): one daily Merit allowance shared by everything
// that plays without the player. Property tests on the pure ledger (engine/economy/timesheet.mjs), then the economy wired
// through it: Ladder auto-battles, the run commendation, Auto turns finished unwatched, old saves and merges.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { chargeTimesheet, daysBetween, mergeTimesheets, openTimesheet, readTimesheet, sourceRoom, timesheetStatus, validateTimesheetRules } from "../../engine/economy/timesheet.mjs";
import { loadEconomy } from "../../scripts/lib/economy-inputs.mjs";
import { Rng } from "../../engine/rng.mjs";
import { EngineSession } from "../../app/mat/engine-session.ts";
import { matchReceipt } from "../../app/career/career-match.ts";
import { meterWords, timesheetLineWords } from "../../app/career/timesheet-words.ts";
import { spendFullPay, withoutFullPay, withoutHandsOn } from "../helpers/full-pay.mjs";

const readJson = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const packs = readJson("../../content/packs.json");
const cards = readJson("../../app/data/cards.json").cards;
const live = packs.earnRules.timesheet;
// The ledger's mechanics (a shared allowance, a bank, the clock) are tested on a fixed rule set, the shape the game
// shipped with before the owner's Dec 17 rooms; the live rooms are tested at the end of this file.
const rules = {
  dailyMerit: 750, carryDays: 3,
  sources: Object.fromEntries(Object.entries(live.sources).filter(([, source]) => !source.free).map(([id, source]) => [id, { label: source.label, ...(id === "offline" ? { dayShare: 0.334 } : {}) }])),
  exempt: live.exempt,
};
// The Timesheet's mechanics on the base earn rules; how live Auto pays inside and past full pay is the last test's.
const withTimesheet = (timesheet) => withoutHandsOn(withoutFullPay({ ...packs, earnRules: { ...packs.earnRules, timesheet } }));
const economy = loadEconomy({ packs: withTimesheet(rules), stamps: null });
const liveEconomy = loadEconomy({ packs, stamps: null });
const fresh = () => economy.newCareer({ profileId: "timesheet", createdAt: "2026-12-11T09:00:00Z", rngSeed: 7 });
const DAY = "2026-12-11";
const addDays = (day, count) => new Date(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)) + count)).toISOString().slice(0, 10);
const SOURCES = Object.keys(rules.sources);

test("the mechanics' fixture is valid: 750 a day, three days of carry, the named sources, offline at most about a third", () => {
  assert.deepEqual(validateTimesheetRules(rules), []);
  assert.deepEqual(SOURCES.sort(), ["auto-continue", "ladder-auto", "offline", "quarterly-review", "unwatched"]);
  assert.equal(Math.floor(rules.dailyMerit * rules.sources.offline.dayShare), 250);
  for (const source of SOURCES) assert.ok(rules.sources[source].label, `${source} has a label for receipts`);
  assert.ok(!packs.earnRules.tables.some((table) => "dailyMeritCap" in table), "no table keeps its own cap any more");
  assert.equal(packs.earnRules.tables.find((table) => table.id === "auto-battle").timesheet, "ladder-auto");
  assert.ok(validateTimesheetRules({ dailyMerit: 750, carryDays: 3, sources: { offline: { dayShare: 2 } } }).length);
});

test("property: unattended Merit on any day never exceeds the allowance plus the bank that day opened with", () => {
  for (let seed = 1; seed <= 60; seed += 1) {
    const rng = new Rng(seed);
    let sheet = readTimesheet(null);
    let day = DAY;
    const firstDay = day;
    let latest = day;
    let total = 0;
    const paidOn = new Map();
    const openedWith = new Map();
    for (let step = 0; step < 400; step += 1) {
      const roll = rng.next();
      // Mostly the same day; sometimes a new day, a long absence, or the clock set back.
      if (roll < 0.08) day = addDays(day, 1);
      else if (roll < 0.1) day = addDays(day, 2 + Math.floor(rng.next() * 6));
      else if (roll < 0.115) day = addDays(day, -1 - Math.floor(rng.next() * 3));
      const ledgerDay = daysBetween(latest, day) > 0 ? day : latest;
      latest = ledgerDay;
      if (!openedWith.has(ledgerDay)) openedWith.set(ledgerDay, timesheetStatus(sheet, rules, ledgerDay).carried);
      const source = SOURCES[Math.floor(rng.next() * SOURCES.length)];
      const merit = Math.floor(rng.next() * 400);
      const charge = chargeTimesheet(sheet, rules, { day, source, merit, unpaid: rng.next() < 0.05 });
      sheet = charge.sheet;
      assert.ok(charge.paid >= 0 && charge.paid <= merit);
      assert.equal(charge.paid + charge.short, charge.asked);
      assert.equal(sheet.day, ledgerDay, "a charge lands on the latest day the ledger has seen");
      assert.ok(sheet.carried >= 0 && sheet.carried <= rules.dailyMerit * rules.carryDays, "the bank never holds more than three days");
      assert.ok((sheet.bySource.offline ?? 0) <= Math.floor(rules.dailyMerit * rules.sources.offline.dayShare), "offline takes at most its share of a day");
      paidOn.set(ledgerDay, (paidOn.get(ledgerDay) ?? 0) + charge.paid);
      total += charge.paid;
    }
    for (const [ledgerDay, paid] of paidOn) assert.ok(paid <= rules.dailyMerit + openedWith.get(ledgerDay), `seed ${seed}, ${ledgerDay}: ${paid} paid`);
    assert.ok(total <= rules.dailyMerit * (daysBetween(firstDay, latest) + 1), `seed ${seed}: never more than one allowance per calendar day`);
  }
});

test("unused days bank for up to three days; today's allowance is spent before the bank", () => {
  let sheet = chargeTimesheet(readTimesheet(null), rules, { day: DAY, source: "ladder-auto", merit: 300 }).sheet;
  assert.equal(timesheetStatus(sheet, rules, addDays(DAY, 1)).carried, 450, "yesterday's leftover banks");
  assert.equal(timesheetStatus(sheet, rules, addDays(DAY, 2)).carried, 1200, "a missed day banks in full");
  const away = timesheetStatus(sheet, rules, addDays(DAY, 10));
  assert.deepEqual([away.carried, away.bankedDays, away.available], [2250, 3, 3000], "a long absence banks three days, no more");
  sheet = chargeTimesheet(sheet, rules, { day: addDays(DAY, 10), source: "offline", merit: 1000 }).sheet;
  assert.deepEqual([sheet.used, sheet.carried], [250, 2250], "offline is held to its share, from today's allowance");
  const big = chargeTimesheet(sheet, rules, { day: addDays(DAY, 10), source: "auto-continue", merit: 1000 });
  assert.deepEqual([big.paid, big.sheet.used, big.sheet.carried], [1000, 1250, 1750], "500 left today, then 500 from the bank");
});

test("turning the clock back never refills the Timesheet; turning it forward gains at most the bank", () => {
  const spent = chargeTimesheet(readTimesheet(null), rules, { day: DAY, source: "ladder-auto", merit: 750 }).sheet;
  const back = chargeTimesheet(spent, rules, { day: addDays(DAY, -1), source: "ladder-auto", merit: 100 });
  assert.equal(back.paid, 0, "yesterday's date charges today's full ledger");
  const forward = timesheetStatus(spent, rules, addDays(DAY, 365));
  assert.equal(forward.available, rules.dailyMerit * (rules.carryDays + 1));
});

test("an unknown source is refused, and Keep going unpaid charges and pays nothing", () => {
  const unknown = chargeTimesheet(readTimesheet(null), rules, { day: DAY, source: "job-board", merit: 100 });
  assert.deepEqual([unknown.paid, unknown.refused], [0, "unknown-source"]);
  const unpaid = chargeTimesheet(readTimesheet(null), rules, { day: DAY, source: "auto-continue", merit: 100, unpaid: true });
  assert.deepEqual([unpaid.paid, unpaid.unpaid, unpaid.sheet.used], [0, true, 0]);
  assert.equal(sourceRoom(readTimesheet(null), rules, DAY, "offline"), 250);
});

test("old saves read as no carry: the old auto-battle cap counts as today's use, and nothing is banked", () => {
  assert.deepEqual(readTimesheet(undefined, { "auto-battle": { day: DAY, merit: 600 } }), { day: DAY, used: 600, carried: 0, bySource: { "ladder-auto": 600 } });
  assert.deepEqual(readTimesheet(undefined, undefined), { day: null, used: 0, carried: 0, bySource: {} });
  const old = { ...fresh(), capped: { "auto-battle": { day: DAY, merit: 600 } } };
  delete old.timesheet;
  const status = economy.timesheet(old, DAY);
  assert.deepEqual([status.used, status.carried, status.available], [600, 0, 150]);
  assert.equal(economy.timesheet(old, addDays(DAY, 1)).carried, 150, "only that day's leftover banks the next day");
  assert.deepEqual(readTimesheet({ day: "nonsense", used: -5, carried: "x", bySource: { "Bad Id": 3, offline: 2.7 } }), { day: null, used: 0, carried: 0, bySource: { offline: 2 } }, "a stored ledger is checked field by field");
});

test("two devices merge to the later day, or on the same day the larger use and the smaller bank", () => {
  const a = { day: DAY, used: 200, carried: 1500, bySource: { "ladder-auto": 200 } };
  const b = { day: DAY, used: 100, carried: 900, bySource: { offline: 100 } };
  assert.deepEqual(mergeTimesheets(a, b), { day: DAY, used: 200, carried: 900, bySource: { "ladder-auto": 200, offline: 100 } });
  assert.deepEqual(mergeTimesheets(a, { ...b, day: addDays(DAY, 1) }), { ...b, day: addDays(DAY, 1) });
  const merged = economy.mergeCareers({ ...fresh(), timesheet: a }, { ...fresh(), timesheet: b });
  assert.equal(merged.timesheet.carried, 900);
});

// ---- The economy wired through the Timesheet ---------------------------------------------------

const ladderBout = (id, day = DAY, extra = {}) => ({ matchId: `ladder:${id}`, mode: "quick-duel", table: "auto-battle", result: "win", rounds: 6, difficulty: "certified", promotions: 1, opponents: 1, day, at: `${day}T10:00:00Z`, ...extra });
const matBout = (id, control, day = DAY, extra = {}) => ({ matchId: `mat:${id}`, mode: "quick-duel", table: "vs-bots", result: "win", rounds: 6, difficulty: "certified", promotions: 1, opponents: 1, day, at: `${day}T10:00:00Z`, ...(control ? { control } : {}), ...extra });

test("a Ladder auto-battle is charged to the Timesheet as ladder-auto, named on the receipt and the payroll", () => {
  const { state, payroll } = economy.applyMatchResult(fresh(), ladderBout(1));
  const line = payroll.lines.find((entry) => entry.id === "timesheet");
  assert.ok(payroll.merit > 0);
  assert.deepEqual({ source: line.source, charged: line.charged, short: line.short, used: line.used, allowance: line.allowance }, { source: "ladder-auto", charged: payroll.merit, short: 0, used: payroll.merit, allowance: 750 });
  assert.equal(state.receipts.at(-1).source, "ladder-auto");
  assert.equal(state.timesheet.bySource["ladder-auto"], payroll.merit);
  assert.match(timesheetLineWords(line), /^Timesheet · Ladder auto-battle: \d+ Merit charged \(\d+ \/ 750 today\)$/);
});

test("Ladder auto-battles stop paying when the Timesheet is full, and yesterday's unused allowance carries", () => {
  let state = fresh();
  let paid = 0;
  let last = null;
  for (let index = 0; index < 200; index += 1) {
    last = economy.applyMatchResult(state, ladderBout(index));
    state = last.state; paid += last.payroll.merit;
  }
  assert.equal(paid, 750, "one day's allowance, exactly");
  assert.equal(state.receipts.at(-1).counted, 0, "history knows the difference between zero Clearance and an older receipt that lacked the field");
  const full = last.payroll.lines.find((entry) => entry.id === "timesheet");
  assert.ok(full.short > 0);
  assert.match(timesheetLineWords(full), /^Timesheet full · Ladder auto-battle: \d+ Merit not paid/);
  // Two days later: one full day missed banks 750; the spent day banks nothing.
  const later = addDays(DAY, 2);
  assert.equal(economy.timesheet(state, later).available, 1500);
});

test("property: a Rematch -> Auto -> Skip loop is bounded by the Timesheet", () => {
  for (const turns of [4, 8, 13]) {
    let state = fresh();
    let paid = 0;
    for (let index = 0; index < 150; index += 1) {
      const { state: next, payroll } = economy.applyMatchResult(state, matBout(`${turns}:${index}`, { turns, autoTurns: turns, unwatchedTurns: turns }));
      state = next; paid += payroll.merit;
    }
    assert.ok(paid <= rules.dailyMerit, `${turns}-turn bouts: ${paid} Merit in a day`);
    assert.equal(paid, rules.dailyMerit, "it pays until the allowance is spent");
    assert.equal(state.receipts.at(-1).source, "unwatched");
  }
});

test("only Auto turns finished unwatched are charged; watched Auto and hand turns stay uncapped", () => {
  const watched = economy.applyMatchResult(fresh(), matBout("w", { turns: 8, autoTurns: 8 })).payroll;
  assert.ok(!watched.lines.some((line) => line.id === "timesheet"), "watched Auto is never charged");
  const half = economy.applyMatchResult(fresh(), matBout("half", { turns: 8, autoTurns: 4, unwatchedTurns: 4 })).payroll;
  const line = half.lines.find((entry) => entry.id === "timesheet");
  // Half the turns yours (100% each), half Auto unwatched (75% each): Auto's part is 0.375 / 0.875 of the pay.
  assert.ok(Math.abs(line.charged - half.merit * (0.375 / 0.875)) <= half.lines.length, `charged ${line.charged} of ${half.merit}`);
  assert.equal(line.source, "unwatched");
  // Once the Timesheet is full, the same bout still pays for the turns you played.
  let state = fresh();
  for (let index = 0; index < 100; index += 1) state = economy.applyMatchResult(state, ladderBout(index)).state;
  const after = economy.applyMatchResult(state, matBout("half-full", { turns: 8, autoTurns: 4, unwatchedTurns: 4 })).payroll;
  const watchedHalf = economy.applyMatchResult(state, matBout("half-watched", { turns: 8, autoTurns: 4 })).payroll;
  const full = after.lines.find((entry) => entry.id === "timesheet");
  assert.deepEqual([full.charged, full.short > 0], [0, true], "the Timesheet is full");
  assert.equal(after.merit, watchedHalf.merit - full.asked, "only the unwatched turns' part goes unpaid");
  assert.ok(after.merit > 0);
  assert.deepEqual(after.lines.find((entry) => entry.id === "auto-share").unwatchedTurns, 4);
});

test("a match played wholly without its player pays Merit only: no tickets, stubs, bonuses or card stamps, whatever its table", () => {
  const offline = economy.applyMatchResult(fresh(), matBout("offline", null, DAY, { timesheet: { source: "offline" }, played: { "DDB-ATK-001": 2 } }));
  assert.equal(offline.payroll.tickets + offline.payroll.stubs, 0);
  assert.ok(!offline.payroll.lines.some((line) => line.id === "first-win-of-day"));
  assert.deepEqual(offline.state.usage ?? {}, {}, "no stamps");
  assert.equal(offline.state.receipts.at(-1).source, "offline");
  assert.ok(offline.payroll.merit <= 250);
  const unpaid = economy.applyMatchResult(fresh(), ladderBout("unpaid", DAY, { timesheet: { source: "auto-continue", unpaid: true } }));
  assert.equal(unpaid.payroll.merit, 0, "Keep going unpaid pays nothing");
  assert.equal(unpaid.state.stats.wins, 1, "but the bout is still filed");
  assert.match(timesheetLineWords(unpaid.payroll.lines.find((line) => line.id === "timesheet")), /^Kept going unpaid · Auto-continue/);
});

test("the run commendation charges its auto-battled share to the Timesheet, as ladder-auto or a named source", () => {
  const run = (state, extra = {}) => economy.applyFieldTestRun(state, { runId: `run-${JSON.stringify(extra)}`, floorsCleared: 7, passed: true, foughtShare: 0, day: DAY, ...extra });
  const auto = run(fresh());
  const line = auto.payroll.lines.find((entry) => entry.id === "timesheet");
  assert.deepEqual([line.source, line.charged], ["ladder-auto", auto.payroll.merit]);
  assert.equal(auto.payroll.tickets, 0);
  assert.equal(run(fresh(), { timesheetSource: "auto-continue" }).payroll.lines.find((entry) => entry.id === "timesheet").source, "auto-continue");
  assert.equal(run(fresh(), { unpaid: true }).payroll.merit, 0);
  const byHand = run(fresh(), { foughtShare: 1 }).payroll;
  assert.ok(!byHand.lines.some((entry) => entry.id === "timesheet"), "a run fought by hand charges nothing");
});

// ---- Unwatched turns on the real engine ------------------------------------------------------

const fighters = cards.filter((card) => card.cardType === "Character").map((card) => card.catalogId);
const newMatch = (seed) => {
  EngineSession.cardPoolSource = () => null;
  EngineSession.careerSource = () => true;
  return new EngineSession({ mode: "quick-duel", seed, fighters: [fighters[2], fighters[6]], humanSeats: [0], rulesVersion: "test", difficulty: "certified", career: true });
};

test("Skip to result marks Auto's turns unwatched; Auto you watch is not", () => {
  const skipped = newMatch(41);
  skipped.setController(0, { kind: "auto", style: "offensive" });
  assert.ok(skipped.runToEnd());
  const split = skipped.turnSplit();
  assert.ok(split.turns > 0);
  assert.deepEqual(split, { turns: split.turns, autoTurns: split.turns, unwatchedTurns: split.turns }, "Rematch, Auto, Skip: every turn unwatched");
  assert.deepEqual(matchReceipt(skipped).control, split, "the receipt carries it to the payroll");

  const watched = newMatch(41);
  watched.setController(0, { kind: "auto", style: "offensive" });
  for (let guard = 0; guard < 5000 && !watched.over; guard += 1) watched.stepBots({ pace: "decision" });
  assert.ok(watched.over);
  assert.equal(watched.turnSplit().unwatchedTurns, undefined, "watched Auto turns are not charged");
  assert.equal(watched.turnSplit().autoTurns, split.autoTurns, "the same bout, the same Auto turns");
});

test("the meter's words", () => {
  assert.equal(meterWords({ used: 310, allowance: 750, carried: 1500, bankedDays: 2, full: false }).sentence, "Timesheet 310 / 750 today (+2 days carried over)");
  assert.equal(meterWords({ used: 750, allowance: 750, carried: 0, bankedDays: 0, full: true }).sentence, "Timesheet 750 / 750 today. Full until tomorrow");
  assert.equal(meterWords({ used: 0, allowance: 750, carried: 140, bankedDays: 0, full: false }).bank, "+140 carried over");
});

test("the Timesheet presents daily and bank spending as separate amounts", () => {
  const banked = meterWords({ used: 863, allowance: 750, carried: 37, bankedDays: 0, full: false });
  assert.equal(banked.sentence, "Timesheet 750 / 750 today · 113 from carry-over (+37 carried over)");
  const line = timesheetLineWords({ used: 863, allowance: 750, carried: 37, charged: 113, short: 0, source: "quarterly-review" });
  assert.match(line, /Quarterly Review coaching.*750 \/ 750 today · 113 from carry-over · 37 carried over/);
});

// ---- The live rooms (owner, Dec 17: "STOP PENALIZING AUTO"; docs/design/auto-pacing-case-study.md, target B) ----------

test("the live rules are data: a room a day per way to earn without you, the Ladder's shared, a watched reel free", () => {
  assert.deepEqual(validateTimesheetRules(live), []);
  assert.equal(live.carryDays, 0, "rooms reset each day");
  const cap = (source) => timesheetStatus(readTimesheet(null), live, DAY, source).allowance;
  assert.deepEqual(["ladder-auto", "auto-continue", "unwatched", "offline", "quarterly-review"].map(cap), [1350, 1350, 1850, 250, 750]);
  assert.equal(live.sources["ladder-auto"].room, live.sources["auto-continue"].room, "the Ladder's auto-battle and auto-continue share one room");
  assert.equal(live.sources["ladder-watched"].free, true);
  for (const id of Object.keys(live.sources)) assert.ok(live.sources[id].label, `${id} has a label for receipts`);
  assert.ok(validateTimesheetRules({ ...live, sources: { a: { label: "a", room: "x", dayMerit: 1 }, b: { label: "b", room: "x", dayMerit: 2 } } }).length, "a room has one cap");
  assert.ok(validateTimesheetRules({ ...live, sources: { a: { label: "a", dayMerit: 1, dayShare: 0.5 } } }).length, "dayMerit or dayShare, not both");
});

test("the Ladder's room is shared: auto-battles and auto-continue together pay at most 1,350 a day", () => {
  let sheet = readTimesheet(null);
  const first = chargeTimesheet(sheet, live, { day: DAY, source: "ladder-auto", merit: 1000 });
  const second = chargeTimesheet(first.sheet, live, { day: DAY, source: "auto-continue", merit: 1000 });
  assert.deepEqual([first.paid, second.paid], [1000, 350]);
  const mat = chargeTimesheet(second.sheet, live, { day: DAY, source: "unwatched", merit: 5000 });
  assert.equal(mat.paid, 1850, "the mat's room is its own");
  sheet = mat.sheet;
  assert.equal(chargeTimesheet(sheet, live, { day: addDays(DAY, 1), source: "ladder-auto", merit: 5000 }).paid, 1350, "a new day opens every room again");
  assert.equal(timesheetStatus(sheet, live, addDays(DAY, 5)).carried, 0, "nothing banks");
});

test("a Ladder reel watched to its end is never charged and counts in full; skipped, it draws on the Ladder's room and counts at the Ladder's unwatched weight", () => {
  const watched = liveEconomy.applyMatchResult(fresh(), ladderBout("watched", DAY, { timesheet: { source: "ladder-watched" } }));
  assert.ok(watched.payroll.merit > 0);
  assert.ok(!watched.payroll.lines.some((line) => line.id === "timesheet"), "no Timesheet line");
  assert.equal(watched.payroll.counted, watched.payroll.merit, "all of it counts toward the level");
  assert.equal(watched.state.timesheet?.used ?? 0, 0);
  const skipped = liveEconomy.applyMatchResult(fresh(), ladderBout("skipped"));
  const line = skipped.payroll.lines.find((entry) => entry.id === "timesheet");
  assert.deepEqual([line.source, line.allowance], ["ladder-auto", 1350], "the receipt shows the Ladder's room");
  assert.equal(skipped.payroll.merit, watched.payroll.merit, "the same pay");
  // Full pay or not, a skipped reel never out-levels watching it (lead's option B).
  const weight = liveEconomy.packs.earnRules.clearance.weights["ladder-auto"];
  assert.ok(Math.abs(skipped.payroll.counted - skipped.payroll.merit * weight) <= skipped.payroll.lines.length, `${skipped.payroll.counted} of ${skipped.payroll.merit}`);
  assert.equal(skipped.payroll.tickets + skipped.payroll.stubs, 0, "skipped, it pays no tickets");
  const late = liveEconomy.applyMatchResult(spendFullPay(fresh(), DAY), ladderBout("skipped-late"));
  assert.ok(late.payroll.counted < late.payroll.merit, "past the day's full pay, counted at the Ladder's unwatched weight");
});
