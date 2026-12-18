import assert from "node:assert/strict";
import test from "node:test";
import { currentDirectedFloor, directedFirstAwards, fileDirectedChoice } from "../../engine/ladder/directed-progress.mjs";
import { newRun, stopsFor } from "../../engine/ladder/run.mjs";

const fixture = () => newRun("DDB-CHR-CORE-004", 17, "2026-12-14T18:00:00.000Z");
const place = (run, kind) => stopsFor(run).findIndex((stop) => stop.floor === 0 && stop.kind === kind);

function choose(run, kind) {
  const stop = place(run, kind);
  return fileDirectedChoice({ ...run, stop }, { ...run, stop: stop + 1 });
}

test("a clear needs decisions of distinct types and a filed win, and pays 25 once", () => {
  const run = fixture();
  const stops = stopsFor(run);
  const nextFloor = stops.findIndex((stop) => stop.floor === 1);
  const boss = place(run, "boss");
  const cleared = { ...run, stop: nextFloor, bouts: [{ won: true, stop: boss }] };
  assert.deepEqual(directedFirstAwards(cleared), [], "passing a floor on Standing Orders gives no directed award");
  const kitOnly = choose(choose(run, "supply"), "boon");
  assert.deepEqual(directedFirstAwards({ ...cleared, directedStops: kitOnly.directedStops }), [], "two kit selections are one type of choice");
  const directed = choose(kitOnly, "infirmary");
  const ready = { ...cleared, directedStops: directed.directedStops };
  const awards = directedFirstAwards(ready);
  assert.deepEqual(awards.map(({ floor, merit }) => [floor, merit]), [[1, 25]]);
  assert.deepEqual(directedFirstAwards(ready, [awards[0].id]), [], "the grant key is stable after reopening or replaying a run");
  assert.deepEqual(directedFirstAwards({ ...ready, bouts: [] }), [], "choices alone cannot pay a clear");
});

test("a fully directed successful pass earns one more 50", () => {
  const run = fixture();
  const stops = stopsFor(run);
  const choices = stops.flatMap((stop, index) => stop.segment === "floor" && ["infirmary", "boon"].includes(stop.kind) ? [index] : []);
  const bouts = stops.flatMap((stop, index) => stop.kind === "boss" ? [{ won: true, stop: index }] : []);
  const awards = directedFirstAwards({ ...run, status: "won", directedStops: choices, bouts });
  assert.equal(awards.filter((award) => award.kind === "floor").length, 7);
  assert.equal(awards.find((award) => award.kind === "pass").merit, 50);
  assert.equal(awards.reduce((sum, award) => sum + award.merit, 0), 225);
});

test("a full Timesheet cannot block directed progress or permit a duplicate after a reload", async () => {
  const { createCareerStore, economy, exportCode, parseCode } = await import("../../app/career/career.ts");
  const { fileDirectedLadderPay } = await import("../../app/ladder/ladder-objective-pay.ts");
  const day = "2026-12-14";
  const clock = new Date(2026, 11, 14, 12);
  const memory = new Map();
  const storage = { getItem: (key) => memory.get(key) ?? null, setItem: (key, value) => memory.set(key, value), removeItem: (key) => memory.delete(key) };
  const makeStore = () => createCareerStore({ storage: () => storage, now: () => clock, random: () => 0.42 });
  const store = makeStore();
  const start = store.get().state;
  const room = economy.timesheet(start, day, "ladder-auto").allowance;
  const paid = economy.applyMatchResult({ ...start, timesheet: { day, used: room, carried: 0, bySource: { "ladder-auto": room } } }, { day, matchId: "preview-cap", mode: "quick-duel", table: "auto-battle", result: "win", rounds: 7, difficulty: "certified" });
  assert.equal(paid.payroll.merit, 0);
  const { careerRecordText } = await import("../../app/career/career.ts");
  const { saveKey } = await import("../../app/platform/save-manifest.ts");
  storage.setItem(saveKey("paper-fu-career-v1"), careerRecordText(paid.state));
  const credited = makeStore();
  const run = choose(choose(fixture(), "infirmary"), "boon");
  const stops = stopsFor(run);
  const cleared = { ...run, stop: stops.findIndex((stop) => stop.floor === 1), bouts: [{ won: true, stop: place(run, "boss") }] };
  const [receipt] = fileDirectedLadderPay(cleared, credited);
  assert.equal(receipt.merit, 25);
  assert.equal(receipt.counted, 25);
  assert.equal(economy.timesheet(credited.get().state, day).used, room);
  assert.deepEqual(fileDirectedLadderPay(cleared, makeStore()), []);
  const imported = await parseCode(await exportCode(credited.get().state));
  const merged = economy.mergeCareers(credited.get().state, imported);
  assert.deepEqual(directedFirstAwards(cleared, merged.claimedGrants), []);
});

test("a repeat needs an empty Timesheet, recorded wins and real decisions on two directed floors", async () => {
  const { prepareDirectedRepeat, directedRepeatAwards } = await import("../../engine/ladder/directed-progress.mjs");
  const { rngAt } = await import("../../engine/ladder/walk.mjs");
  const run = fixture();
  const stops = stopsFor(run);
  const chosenTypes = ["boon", "event", "infirmary"];
  const choices = [1, 2].flatMap((floor) => chosenTypes.map((kind) => stops.findIndex((stop) => (
    stop.floor === floor && stop.segment === "floor" && stop.kind === kind
  )))).sort((a, b) => a - b);
  const bosses = [1, 2].map((floor) => stops.findIndex((stop) => stop.floor === floor && stop.kind === "boss"));
  const bouts = bosses.map((stop) => ({ won: true, stop, opponentId: "DDB-CHR-CORE-002", auto: true, attempt: 0 }));
  const receipts = bouts.map((bout) => {
    const seed = (rngAt(run, stops[bout.stop], 3).next() * 2 ** 31) >>> 0 || 1;
    return { matchId: `quick-duel:${seed}:${run.fighterId}+${bout.opponentId}`, merit: 0, stubs: 0, tickets: 0 };
  });
  const start = Date.UTC(2026, 11, 14, 20);
  const before = { ...run, stop: bosses[1] };
  const after = {
    ...run, stop: stops.findIndex((stop) => stop.floor === 3),
    bouts, directedStops: choices, directedChoiceTimes: Object.fromEntries(choices.map((index, order) => [index, start + order * 30_000])),
  };
  const initial = directedFirstAwards(after).map(({ id }) => id);
  const context = { timesheet: { day: "2026-12-14", full: true }, now: start + 180_000, claimedGrants: initial, receipts, ticketMerit: 50 };
  const earned = prepareDirectedRepeat(before, after, context);
  assert.equal(directedRepeatAwards(earned)[0].merit, 19, "the fastest modeled three minutes pay below hand-play pace");
  assert.ok(directedRepeatAwards(earned)[0].merit * 60 / 3 < 646);
  assert.equal(prepareDirectedRepeat(before, after, { ...context, timesheet: { ...context.timesheet, full: false } }), after);
  assert.equal(prepareDirectedRepeat(before, after, { ...context, claimedGrants: [] }), after, "first clears and repeats do not stack at the same checkpoint");
  assert.equal(prepareDirectedRepeat(before, { ...after, directedChoiceTimes: undefined }, context).directedRepeatAwards, undefined);
  const missingReceipt = prepareDirectedRepeat(before, after, { ...context, receipts: receipts.slice(0, 1) });
  assert.equal(missingReceipt.directedRepeatAwards, undefined, "a missing bout receipt cannot earn a repeat");
  assert.equal(missingReceipt.directedRepeatMiss.reason, "receipts");
  assert.equal(prepareDirectedRepeat(after, after, context), after, "cleared floors cannot become eligible later");
  const paidBouts = prepareDirectedRepeat(before, after, { ...context, receipts: [{ ...receipts[0], merit: 19 }, receipts[1]] });
  assert.equal(paidBouts.directedRepeatAwards, undefined, "bout earnings already use the activity budget");
  assert.equal(paidBouts.directedRepeatMiss.reason, "bout-pay");

  const quick = { ...after, directedChoiceTimes: Object.fromEntries(choices.map((index, order) => [index, start + order * 3_000])) };
  const opened = currentDirectedFloor({ ...quick, stop: bosses[1] }, initial).repeat;
  assert.deepEqual([opened.firstClearsReady, opened.decisionsMade, opened.typesUsed, opened.seconds], [true, 6, 3, 15]);
  assert.deepEqual([opened.minimumSeconds, opened.maximumGap], [120, 90]);
  const missedTime = prepareDirectedRepeat(before, quick, { ...context, now: start + 18_000 });
  assert.equal(missedTime.directedRepeatAwards, undefined);
  assert.deepEqual(missedTime.directedRepeatMiss, { atStop: quick.stop, endFloor: 3, reason: "time", decisionsMade: 6, typesUsed: 3, seconds: 18 });

  const longer = { ...after, directedChoiceTimes: Object.fromEntries(choices.map((index, order) => [index, start + order * 70_000])) };
  const slow = { ...context, now: start + 420_000 };
  assert.equal(directedRepeatAwards(prepareDirectedRepeat(before, longer, slow))[0].merit, 24, "normal sustained effort reaches the trial ceiling");
  const already = directedRepeatAwards(earned)[0].id;
  const previousRun = already.replace(run.id, "field-9");
  const tapered = prepareDirectedRepeat(before, longer, { ...slow, claimedGrants: [...initial, previousRun] });
  assert.equal(directedRepeatAwards(tapered)[0].merit, 17, "doing the same easier window again tapers instead of hitting a hard cap");
  assert.deepEqual(directedRepeatAwards(tapered, [directedRepeatAwards(tapered)[0].id]), [], "reloading a paid run does not pay a second time");
});

test("the Ladder's directed awards pay only through the reward door's idea pay (AE-8)", async () => {
  const { fileDirectedLadderPay } = await import("../../app/ladder/ladder-objective-pay.ts");
  const run = choose(choose(fixture(), "infirmary"), "boon");
  const stops = stopsFor(run);
  const cleared = { ...run, stop: stops.findIndex((stop) => stop.floor === 1), bouts: [{ won: true, stop: place(run, "boss") }] };
  const filed = [];
  // A store that is only the door: a payer that went around it (grantRewards, recordMatch) would throw here.
  const door = { get: () => ({ status: "career", state: { claimedGrants: [], receipts: [] } }), fileIdeaPay: (rule, id, options) => { filed.push({ rule, id, options }); return { merit: options.units }; } };
  const paid = fileDirectedLadderPay(cleared, door);
  assert.deepEqual(filed.map(({ rule, options }) => [rule, options]), [["directed-ladder-floor", { units: 25 }]]);
  assert.deepEqual(paid, [{ merit: 25 }]);
});
