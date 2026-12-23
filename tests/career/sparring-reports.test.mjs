// Offline sparring reports (docs/proposals/progression-plan.md §3.2, milestone M6, owner's rule: one report per hour
// away). Each report replays from its seed; the clock only decides how many there are; a sheet pays at most the
// Timesheet's offline share and never tickets, stubs, stamps or the match record; a sheet files itself the moment it
// is played, once, whether or not the player ever reads it; and many reports read as one sheet.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { accrueAway, emptyAway, HOUR_MS, readAway, readSlip, reportSeed, sheetReports, sparringPartner, startSheet } from "../../engine/economy/away.mjs";
import { shareOut } from "../../engine/economy/collection.mjs";
import { loadEconomy } from "../../scripts/lib/economy-inputs.mjs";
import { EngineSession } from "../../app/mat/engine-session.ts";
import { clashData } from "../../app/mat/clash-engine.ts";
import { playReport, reportFacts, sparringSetup } from "../../app/career/away-sim.ts";
import { summariseSheet, bestMoment } from "../../app/career/away-summary.ts";
import { accrueNow, AWAY_RULES, collectAwaySlip, fileSheetReports, markHere, readAwayRecord, setDrill, sheetToPlay } from "../../app/career/away.ts";
import { createCareerStore } from "../../app/career/career.ts";
/** Every Merit paid: counted toward the level plus Merit only (sparring reports count at the offline weight). */
const lifetime = (state) => economy.lifetimeMerit(state);

EngineSession.cardPoolSource = () => null;
EngineSession.careerSource = () => false;

const readJson = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const packs = readJson("../../content/packs.json");
const economy = loadEconomy({ packs, stamps: null });
const fresh = () => economy.newCareer({ profileId: "sparring", createdAt: "2026-12-11T09:00:00Z", rngSeed: 7 });
const DAY = "2026-12-11";
const NOW = Date.UTC(2026, 11, 11, 9);
const ROSTER = clashData().cards.filter((card) => card.cardType === "Character").map((card) => card.catalogId);
const OFFLINE_SHARE = packs.earnRules.timesheet.sources.offline.dayMerit;
const sheetOf = (count, id = "p:1") => ({ id, fighterId: ROSTER[3], style: "balanced", edition: "first-printing", count });
const specsOf = (sheet) => sheetReports(sheet, ROSTER).map((report) => ({ ...report, difficulty: "certified" }));
const wins = (count) => Array.from({ length: count }, () => ({ won: true }));

function memoryStorage() {
  const map = new Map();
  return { map, getItem: (key) => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key) };
}

test("each report replays exactly from its seed: the same bout, the same facts, the same decisions", () => {
  const [spec] = specsOf(sheetOf(1));
  const first = playReport(spec);
  const again = playReport(spec);
  assert.deepEqual(again.facts, first.facts);
  assert.deepEqual(again.saved.decisions, first.saved.decisions);
  assert.ok(first.saved.decisions.length > 10, "a real bout was played");
  const restored = EngineSession.restore(JSON.parse(JSON.stringify(first.saved)));
  assert.ok(restored, "the saved report restores, so the bout reel can play it back");
  assert.equal(restored.game.winner, first.facts.won ? 0 : 1);
  assert.deepEqual(reportFacts(spec, restored.game), first.facts);
  assert.equal(sparringSetup(spec).table.cardPool, null, "a report never reads the player's collection");
});

// Owner, Dec 17: "Away-sparring saves move to the new save format." Both seats' judgements ride in the save as setup
// controllers (format 2), so a report's save says who played it; the bout itself is the one the old wrapper played.
test("a report's save is the current format and names both seats' judgements, and plays the same bout as before", async () => {
  const { SAVE_FORMAT } = await import("../../engine/bout/session.mjs");
  const { policyFor, seatedPolicy } = await import("../../engine/bout/policy.mjs");
  const { autoStyleById } = await import("../../app/mat/auto-styles.ts");
  const { playOut } = await import("../../app/mat/play-out.ts");
  for (const spec of specsOf(sheetOf(3))) {
    const { saved, facts } = playReport(spec);
    assert.equal(saved.format, SAVE_FORMAT);
    assert.deepEqual(saved.setup.controllers.map((controller) => controller.kind), ["computer", "computer"]);
    assert.deepEqual(saved.setup.controllers[1].spec, { level: spec.difficulty });
    const seats = [policyFor({ level: spec.difficulty, habits: autoStyleById(spec.style).habits, peeksAtHand: false }), policyFor({ level: spec.difficulty })];
    const { controllers: _, ...oldSetup } = sparringSetup(spec);
    const old = playOut(oldSetup, { computer: seatedPolicy((seat) => seats[seat === 0 ? 0 : 1]) });
    assert.deepEqual(saved.decisions, old.save().decisions, `report ${spec.n}: the same decisions`);
    assert.deepEqual(facts, reportFacts(spec, old.game), `report ${spec.n}: the same facts`);
    assert.ok(EngineSession.restore(JSON.parse(JSON.stringify(saved))), "the bout reel can still play it back");
  }
});

test("the wall clock decides how many reports there are, never how they play", () => {
  const record = { ...emptyAway(), clock: NOW };
  const early = startSheet(accrueAway(record, AWAY_RULES, NOW + 3 * HOUR_MS).record, { profileId: "p", fighterId: ROSTER[3], style: "balanced", edition: "first-printing" });
  const late = startSheet(accrueAway({ ...record, clock: NOW + 40 * HOUR_MS }, AWAY_RULES, NOW + 47 * HOUR_MS).record, { profileId: "p", fighterId: ROSTER[3], style: "balanced", edition: "first-printing" });
  assert.equal(early.sheet.count, 3);
  assert.equal(late.sheet.count, 7);
  assert.equal(early.sheet.id, late.sheet.id);
  assert.deepEqual(specsOf(late.sheet).slice(0, 3), specsOf(early.sheet), "the first three reports are the same bouts whenever they are played");
  assert.equal(reportSeed("p:1", 2), reportSeed("p:1", 2));
  assert.notEqual(reportSeed("p:1", 2), reportSeed("p:2", 2));
  for (const report of specsOf(sheetOf(24))) assert.notEqual(report.opponentId, report.fighterId);
  assert.equal(sparringPartner(5, [ROSTER[3]], ROSTER[3]), ROSTER[3], "a roster of one spars with itself rather than nobody");
});

/** A career partway into Level 20, 800 Merit short of its next quarter milestone, so a small sheet crosses no milestone. */
const midLevel = () => economy.settle({ ...fresh(), merit: economy.levels.find((entry) => entry.level === 20).meritTotal + 100, levelFloor: 20 }).state;

test("a sheet pays hand-rate Merit (earnRules.fullPay), Merit only, charged to the Timesheet's offline source", () => {
  const start = midLevel();
  const { state, payroll, perReport } = economy.applySparringSheet(start, { sheetId: "s1", reports: [{ won: true }, { won: false }], day: DAY });
  assert.equal(payroll.eligible, true);
  assert.equal(payroll.merit, 100 + 40, "a win and a loss at the hand rate, no first-win bonus");
  assert.deepEqual(perReport, [100, 40]);
  assert.equal(payroll.tickets, 0);
  assert.equal(payroll.stubs, 0);
  assert.deepEqual(state.wallet, start.wallet, "no tickets, stubs or anything else in the wallet");
  assert.deepEqual(state.stats, start.stats, "sparring is not in the match record");
  assert.deepEqual(state.streak, start.streak);
  assert.deepEqual(state.usage ?? {}, start.usage ?? {}, "no card stamps");
  assert.equal(state.timesheet.bySource.offline, 140);
  assert.equal(state.receipts.at(-1).source, "offline");
  assert.equal(state.receipts.at(-1).counted, payroll.counted, "payroll history keeps the filed direct Clearance split");
  assert.equal(payroll.lines.find((line) => line.id === "timesheet").source, "offline");
});

test("offline pay never passes its Timesheet share: 24 wins pay 250, a second sheet that day pays nothing", () => {
  const first = economy.applySparringSheet(fresh(), { sheetId: "full", reports: wins(24), day: DAY });
  assert.equal(first.payroll.merit, OFFLINE_SHARE);
  assert.equal(first.perReport.reduce((sum, merit) => sum + merit, 0), OFFLINE_SHARE, "the share is spread over the reports");
  assert.ok(Math.max(...first.perReport) - Math.min(...first.perReport) <= 1, "equal wins are paid equally");
  assert.ok(first.payroll.lines.find((line) => line.id === "timesheet").short > 0);
  const second = economy.applySparringSheet(first.state, { sheetId: "again", reports: wins(5), day: DAY });
  assert.equal(second.payroll.merit, 0);
  const tomorrow = economy.applySparringSheet(first.state, { sheetId: "tomorrow", reports: wins(2), day: "2026-12-12" });
  assert.equal(tomorrow.payroll.merit, 200, "a new day opens a new share");
});

test("offline pay is also bounded by what is left on the Timesheet when other unattended play used it", () => {
  // Today's rooms (packs.json) never add up to more than the day, so the shared bound is shown on a one-allowance sheet.
  const shared = { dailyMerit: 750, carryDays: 0, sources: { ...packs.earnRules.timesheet.sources, "ladder-auto": { label: "Ladder auto-battle" }, offline: { label: "Sparring reports", dayMerit: 250 } } };
  const economy = loadEconomy({ packs: { ...packs, earnRules: { ...packs.earnRules, timesheet: shared } }, stamps: null });
  let state = fresh();
  for (let index = 0; index < 200; index += 1) {
    state = economy.applyMatchResult(state, { matchId: `ladder:${index}`, mode: "quick-duel", table: "auto-battle", result: "win", rounds: 6, difficulty: "certified", promotions: 0, opponents: 1, day: DAY, at: `${DAY}T10:00:00Z` }).state;
  }
  assert.equal(economy.timesheet(state, DAY).available, 0);
  assert.equal(economy.applySparringSheet(state, { sheetId: "late", reports: wins(10), day: DAY }).payroll.merit, 0);
});

test("property: whatever the sheets, offline Merit on a day never passes the share", () => {
  let state = fresh();
  for (let index = 0; index < 40; index += 1) {
    const count = 1 + (index * 7) % 24;
    state = economy.applySparringSheet(state, { sheetId: `p${index}`, reports: Array.from({ length: count }, (_, n) => ({ won: (n + index) % 3 !== 0 })), day: DAY }).state;
    assert.ok(economy.timesheet(state, DAY).bySource.offline <= OFFLINE_SHARE);
  }
});

test("a sheet files once: the same sheet id never pays twice", () => {
  const first = economy.applySparringSheet(fresh(), { sheetId: "once", reports: wins(2), day: DAY });
  const again = economy.applySparringSheet(first.state, { sheetId: "once", reports: wins(2), day: DAY });
  assert.equal(again.payroll.eligible, false);
  assert.equal(again.payroll.reason, "already-paid");
  assert.equal(again.state, first.state);
});

test("shareOut splits a total in whole numbers that add up, in proportion", () => {
  assert.deepEqual(shareOut(10, [1, 1, 1]), [4, 3, 3]);
  assert.deepEqual(shareOut(0, [5, 5]), [0, 0]);
  assert.deepEqual(shareOut(84, [60, 24]), [60, 24]);
  assert.equal(shareOut(250, Array(24).fill(60)).reduce((a, b) => a + b, 0), 250);
});

// ---- The record: accrue, play, file, collect ----------------------------------------------------------------------

function awayWorld() {
  const storage = memoryStorage();
  let now = NOW;
  const career = createCareerStore({ storage: () => storage, now: () => new Date(now), random: () => 0.5 });
  const deps = {
    storage, now: () => now,
    career: { profileId: () => career.get().state?.profileId ?? null, creditPaidTimeOff: (hours) => career.creditPaidTimeOff(hours), paidTimeOff: () => career.paidTimeOff(), recordSparringSheet: (sheet) => career.recordSparringSheet(sheet), timesheet: () => career.timesheet() },
    roster: () => ROSTER, owned: () => ROSTER.slice(0, 6), lastFighter: () => ROSTER[4], style: () => "balanced", edition: () => "first-printing",
  };
  return { storage, career, deps, advance: (hours) => { now += hours * HOUR_MS; } };
}

test("away for three hours: three reports, 30 Paid Time Off, and the last fighter played trains by default", () => {
  const world = awayWorld();
  markHere(world.deps);
  world.advance(3.5);
  const gained = accrueNow(world.deps);
  assert.deepEqual(gained, { hours: 3, reports: 3, pto: 30 });
  assert.equal(world.career.paidTimeOff().bank, 30);
  const { sheet, specs } = sheetToPlay(world.deps);
  assert.equal(sheet.count, 3);
  assert.equal(sheet.fighterId, ROSTER[4]);
  assert.deepEqual(specs.map((spec) => spec.n), [1, 2, 3]);
  setDrill(ROSTER[1], world.deps);
  assert.equal(sheetToPlay(world.deps).sheet.fighterId, ROSTER[4], "a sheet already started keeps its fighter");
});

test("the sheet files itself when played, read or not, exactly once; Collect only puts the slip away", () => {
  const world = awayWorld();
  markHere(world.deps);
  world.advance(2);
  accrueNow(world.deps);
  const { sheet, specs } = sheetToPlay(world.deps);
  const facts = specs.map((spec) => playReport(spec).facts);
  const meritBefore = lifetime(world.career.get().state);
  const slip = fileSheetReports(sheet, facts, world.deps);
  const paid = lifetime(world.career.get().state) - meritBefore;
  assert.ok(paid > 0 && paid <= OFFLINE_SHARE);
  assert.equal(slip.merit, paid);
  assert.equal(Object.values(slip.paid).reduce((sum, merit) => sum + merit, 0), paid);
  // Another tab, or a reload mid-way, files the same sheet again: nothing more is paid.
  assert.deepEqual(fileSheetReports(sheet, facts, world.deps), slip);
  assert.equal(lifetime(world.career.get().state) - meritBefore, paid);
  // Ignored: the player never opens it and leaves again. The pay stays; the slip still waits.
  world.advance(1);
  accrueNow(world.deps);
  assert.equal(readAwayRecord(world.storage).slip.id, sheet.id);
  collectAwaySlip(world.deps);
  assert.equal(readAwayRecord(world.storage).slip, null);
  assert.equal(lifetime(world.career.get().state) - meritBefore, paid, "collecting pays nothing more");
  assert.equal(sheetToPlay(world.deps).sheet.count, 1, "the next hour starts the next sheet");
});

test("a sheet interrupted mid-play (the app closed) is played again from the same seeds and filed once", () => {
  const world = awayWorld();
  markHere(world.deps);
  world.advance(2);
  accrueNow(world.deps);
  const started = sheetToPlay(world.deps);
  const again = sheetToPlay(world.deps);
  assert.deepEqual(again, started, "the sheet in play is not restarted or re-dealt");
});

test("many reports read as one sheet: a headline, totals, at most three best moments from different reports", () => {
  const names = { fighter: (id) => `F${id.slice(-2)}`, card: (id) => `Card ${id}` };
  const report = (n, extra) => ({ n, opponentId: `X${n}`, won: true, rounds: 8, hp: 10, maxHp: 20, foeHp: 0, foeMaxHp: 20, bigHit: null, promotions: 1, reversals: 0, ...extra });
  const reports = [
    report(1, { hp: 2 }), report(2, { hp: 20 }), report(3, { bigHit: { damage: 9, card: "ATK-1" } }), report(4, { rounds: 3 }),
    report(5, { won: false, hp: 0 }), ...Array.from({ length: 19 }, (_, index) => report(6 + index, {})),
  ];
  const summary = summariseSheet({ fighterName: "Dan", reports, merit: 250, paid: { 1: 11 }, names });
  assert.equal(summary.headline, "Dan sparred 24 bouts: 23 won, 1 lost.");
  assert.equal(summary.moments.length, 3);
  assert.equal(new Set(summary.moments.map((moment) => moment.n)).size, 3);
  assert.equal(summary.moments[0].kind, "comeback");
  assert.equal(summary.lines.length, 24);
  assert.equal(summary.lines[0].merit, 11);
  assert.match(summary.lines[4].text, /^Lost to/);
  assert.equal(bestMoment(report(9, {}), names), null, "a plain bout has no moment");
  assert.match(summariseSheet({ fighterName: "Dan", reports: [report(1, {})], merit: 0, paid: {}, names }).headline, /won every one/);
});

test("a damaged slip in a save never reaches the sheet: every report it shows is checked", () => {
  assert.equal(readSlip({ id: "p:1", reports: [] }), null, "a slip without its fighter is dropped");
  const slip = readSlip({ id: "p:1", fighterId: ROSTER[3], reports: [null, { n: 2 }, { n: 3, opponentId: ROSTER[1], won: true, hp: "x", bigHit: { damage: 7 } }], paid: { 3: 12, 9: 400 }, merit: -5 });
  assert.equal(slip.reports.length, 1);
  assert.deepEqual(slip.reports[0], { n: 3, opponentId: ROSTER[1], won: true, rounds: 0, hp: 0, maxHp: 0, foeHp: 0, foeMaxHp: 0, bigHit: { damage: 7, card: "" }, promotions: 0, reversals: 0 });
  assert.deepEqual(slip.paid, { 3: 12 });
  assert.equal(slip.merit, 0);
  assert.equal(readAway({ slip: { id: "p:1", reports: "no" } }).slip, null);
  const names = { fighter: (id) => id.split(",")[0], card: (id) => id };
  assert.doesNotThrow(() => summariseSheet({ fighterName: "Dan", reports: slip.reports, merit: slip.merit, paid: slip.paid, names }));
});
