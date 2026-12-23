// What counts toward the Clearance Level (owner, Dec 12: "Stretch the curve we want online playing to be prioritized
// for level increases"; content/packs.json earnRules.clearance, docs/progression.md "What counts toward your level").
// Since Auto's full pay (docs/decisions/auto-rewards/auto-full-pay.md), these weights are how Auto pays once the day's
// full pay is used up, by the minute. The mechanism tests run on `base`, the earn rules without full pay or the
// Hands-on bonus (tests/helpers/full-pay.mjs); what full pay changes is pinned on the live economy.
import assert from "node:assert/strict";
import test from "node:test";
import { Rng } from "../../engine/rng.mjs";
import { createEconomy, validateClearanceRules } from "../../engine/economy/collection.mjs";
import { turnSplit } from "../../engine/seat-control.mjs";
import { createShop } from "../../engine/economy/shop.mjs";
import { CAREER_KEY, createCareerStore, crc32, economy, exportCode, normalizeState, parseCode } from "../../app/career/career.ts";
import { clearanceGoalLabel, clearanceSplitWords, meritOnlyNote, meritOnlyReasons } from "../../app/career/clearance-words.ts";
import { levelMeritOf, revealBeats, revealState } from "../../app/result/payroll-reveal.ts";
import { FIT_AWAY, SESSION, simulate, TARGET_HOURS, typicalHoursToLevels } from "../../scripts/measure/progression-measure.mjs";
import { loadEconomy } from "../../scripts/lib/economy-inputs.mjs";
import shopJson from "../../content/shop.json" with { type: "json" };
import { withoutFullPay, withoutHandsOn } from "../helpers/full-pay.mjs";

const packs = economy.packs;
const rules = packs.earnRules.clearance;
const DAY = "2027-03-02";
const base = loadEconomy({ packs: withoutHandsOn(withoutFullPay(packs)) });
const fresh = (seed = 7) => economy.newCareer({ profileId: `profile-${seed}`, createdAt: "2027-03-01T09:00:00Z", rngSeed: seed });
const receipt = (overrides = {}) => ({ matchId: `m-${Math.random()}`, mode: "quick-duel", table: "vs-bots", result: "win", rounds: 7, difficulty: "certified", promotions: 2, opponents: 1, day: DAY, ...overrides });
const pay = (state, overrides) => base.applyMatchResult(state, receipt(overrides)).payroll;
const payLive = (state, overrides) => economy.applyMatchResult(state, receipt(overrides)).payroll;
const lifetime = (state) => economy.lifetimeMerit(state);

test("the final Clearance Level leads to repeat bonus rewards rather than an extra level", () => {
  const top = economy.levels.at(-1);
  const interval = packs.levelTrack.afterFinalLevel.meritPerReward;
  const eligible = economy.progressOf({ ...fresh(), merit: top.meritTotal + 900 });
  assert.equal(eligible.level, top.level);
  assert.equal(eligible.next, top.meritTotal + interval);
  assert.equal(eligible.span - eligible.into, interval - 900);
  assert.equal(clearanceGoalLabel(eligible), "the next bonus reward");
  assert.equal(clearanceGoalLabel(eligible, true), "the next bonus reward");
  const normal = economy.progressOf({ ...fresh(), merit: top.meritTotal - 1 });
  assert.equal(clearanceGoalLabel(normal), `Clearance Level ${top.level}`);
  assert.equal(clearanceGoalLabel(normal, true), `Level ${top.level}`);
});

test("the rules are data: every Timesheet source and the Paid Time Off bonus say how much counts, and less than playing yourself", () => {
  assert.deepEqual(validateClearanceRules(rules, packs.earnRules.timesheet), []);
  assert.equal(rules.weights.hand, 1, "playing yourself counts in full");
  // Owner, Dec 17 ("STOP PENALIZING AUTO"; docs/design/auto-pacing-case-study.md, target B): Auto you watch counts in
  // full by the minute; everything that plays without you, and is charged to the Timesheet, counts less.
  for (const [source, entry] of Object.entries(packs.earnRules.timesheet.sources)) {
    if (entry.free) assert.ok(rules.weights[source] <= rules.weights.hand, `${source}, watched, counts no more than playing yourself`);
    else assert.ok(rules.weights[source] < rules.weights.watched, `${source} counts less than watched Auto`);
  }
  assert.ok(rules.weights["paid-time-off"] < 1);
  assert.ok(rules.weights.watched <= rules.weights.hand);
  for (const [speed, weight] of Object.entries(rules.watchedBySpeed)) assert.ok(weight * Number(speed) <= rules.weights.hand, `watching at ${speed}x never counts more a minute than playing`);
  const { offline, ...missing } = rules.weights;
  assert.match(validateClearanceRules({ ...rules, weights: missing }, packs.earnRules.timesheet).join(), /no weight for offline/);
  assert.throws(() => createEconomy({ ...packs, earnRules: { ...packs.earnRules, clearance: { ...rules, weights: missing } } }, [], null), /no weight for offline/);
});

test("property: past today's full pay, a bout played by hand counts in full, and no way of handing it to Auto counts more toward the level", () => {
  const rng = new Rng(2027);
  for (let trial = 0; trial < 300; trial += 1) {
    const turns = 6 + Math.floor(rng.next() * 14);
    const autoTurns = Math.floor(rng.next() * (turns + 1));
    const unwatchedTurns = Math.floor(rng.next() * (autoTurns + 1));
    const shape = {
      result: rng.next() < 0.5 ? "win" : "loss", difficulty: ["rookie", "certified", "master"][Math.floor(rng.next() * 3)],
      promotions: Math.floor(rng.next() * 4), mode: rng.next() < 0.5 ? "quick-duel" : "story-mode", event: rng.next() < 0.3 ? "daily" : undefined,
    };
    const hand = pay(fresh(trial), shape);
    assert.equal(hand.counted, hand.merit, "hand play counts in full");
    assert.equal(hand.meritOnly, 0);
    const mixed = pay(fresh(trial), { ...shape, control: { turns, autoTurns, ...(unwatchedTurns ? { unwatchedTurns } : {}) } });
    assert.ok(mixed.counted <= hand.counted, `turns ${turns}/${autoTurns}/${unwatchedTurns}: ${mixed.counted} > ${hand.counted}`);
    assert.ok(mixed.counted <= mixed.merit && mixed.counted + mixed.meritOnly === mixed.merit);
    for (const line of mixed.lines) assert.ok((line.counted ?? line.merit) <= line.merit, `${line.id} never counts more than it paid`);
    for (const source of ["ladder-auto", "auto-continue"]) {
      // Both file on the auto-battle table, as the game files them (app/mat/auto-bout-filing.ts, source "ladder").
      const unattended = pay(fresh(trial), { ...shape, table: "auto-battle", timesheet: { source } });
      // Per minute of the bout's own clock: even finished at 4x the pace, an unattended bout counts less than playing it.
      assert.ok(unattended.counted * 4 < hand.counted, `${source}: ${unattended.counted} x 4 >= ${hand.counted}`);
    }
  }
});

test("the hand-off gap is closed: tapping the first turns and skipping the rest never out-earns playing those turns", () => {
  const turns = 12;
  const full = pay(fresh(), {});
  for (let handTurns = 1; handTurns < turns; handTurns += 1) {
    const payroll = pay(fresh(), { control: { turns, autoTurns: turns - handTurns, unwatchedTurns: turns - handTurns } });
    const handShare = handTurns / turns;
    // Per hand-played turn, a hand-off counts toward the level no more than playing every turn does.
    assert.ok(payroll.counted <= Math.ceil(full.counted * handShare) + Math.ceil(full.merit * (1 - handShare) * rules.weights.unwatched * packs.earnRules.autoPlay.allAutoMeritShare) + 1, `${handTurns} turns`);
    if (handShare < rules.handOffFullCreditShare) {
      const charged = payroll.lines.find((line) => line.id === "timesheet");
      assert.equal(charged.charged, payroll.merit, `${handTurns} turns: the whole bout is on the Timesheet, hand turns included`);
      assert.ok(payroll.counted <= Math.ceil(payroll.merit * rules.weights.unwatched), "and counts as unwatched");
      assert.ok(meritOnlyReasons(payroll.lines).some((reason) => reason.startsWith("a bout handed to Auto")));
    }
  }
  // Played past half by hand, those turns count in full again.
  const half = pay(fresh(), { control: { turns, autoTurns: 6, unwatchedTurns: 6 } });
  assert.ok(half.counted > full.counted / 2 - 1);
  // The simulated hand-off player (a bout every half minute) levels far slower per hour than playing.
  const rate = (auto) => { const { trace } = simulate(base, { hours: 12, seed: 5, only: "quick-duel", auto }); return trace.at(-1).merit / trace.at(-1).minutes; };
  assert.ok(rate("handoff") < rate("none") / 2, `${rate("handoff")} vs ${rate("none")} a minute`);
});

test("property: past today's full pay, hand play always out-levels unattended play per minute, however long the day", () => {
  for (const minutesPerDay of [10, 20, 45, 90, 180]) {
    const session = { ...SESSION, minutesPerDay };
    const perMinute = (options) => { const { trace } = simulate(base, { hours: 15, seed: 3, session: { ...session }, ...options }); return trace.at(-1).merit / trace.at(-1).minutes; };
    const hand = perMinute({ auto: "none" });
    const handoff = perMinute({ auto: "handoff" });
    const watched = perMinute({ auto: "all" });
    assert.ok(handoff < hand, `${minutesPerDay} min a day: hand-off ${handoff.toFixed(2)} vs hand ${hand.toFixed(2)} a minute`);
    assert.ok(watched < hand, `${minutesPerDay} min a day: watched Auto at 2x ${watched.toFixed(2)} vs hand ${hand.toFixed(2)} a minute`);
  }
});

test("time away is fully paid as Merit; the Sparring Sheet counts as full pay counts it, the Paid Time Off bonus little", () => {
  let state = fresh();
  const reports = Array.from({ length: 8 }, (_, index) => ({ won: index % 2 === 0 }));
  // The Sparring Sheet always pays on full pay's rules (engine/economy/collection.mjs applySparringSheet), and past
  // them, on the base rules, it counts at the offline weight.
  for (const [rulesOf, sheetOf] of [[packs.earnRules.fullPay.rules.clearance, economy], [rules, base]]) {
    const sheet = sheetOf.applySparringSheet(state, { sheetId: "s1", reports, day: DAY });
    assert.ok(sheet.payroll.merit > 0);
    assert.equal(sheet.payroll.counted, Math.round(sheet.payroll.merit * rulesOf.weights.offline));
    assert.equal(lifetime(sheet.state) - lifetime(state), sheet.payroll.merit, "every Merit paid is kept");
    assert.equal(sheet.state.merit - state.merit, sheet.payroll.counted, "only the counted part moves the level");
  }
  state = economy.applyPaidTimeOffHours(state, 24).state;
  const withBonus = payLive(state, {});
  const bonus = withBonus.lines.find((line) => line.id === "paid-time-off");
  assert.ok(bonus.merit > 0);
  assert.equal(bonus.counted, Math.round(bonus.merit * rules.weights["paid-time-off"]));
  assert.deepEqual(meritOnlyReasons(withBonus.lines), [`the Paid Time Off bonus (${Math.round(rules.weights["paid-time-off"] * 100)}%)`]);
});

test("the measured table: 60 minutes a day reaches Level 30 near its target with time away, slower without, much slower all skipped on Auto", () => {
  // Curve revision 5 (docs/decisions/auto-rewards/auto-full-pay.md AFP-6: refit to typical play with the Hands-on bonus)
  // at the decided 60-minute session, around the Level 30 target (TARGET_HOURS, 50 h). Without time away is measured at
  // 58.6 h: the refit fits the typical mix with time away, so the gap without it widened from 1.15x to 1.2x.
  const target = TARGET_HOURS[30];
  const at30 = (options) => typicalHoursToLevels(economy, options)[29].hours;
  const withAway = at30({ away: FIT_AWAY });
  const without = at30({});
  const allAuto = at30({ auto: "handoff", horizon: 400 });
  assert.ok(withAway >= target * 0.95 && withAway <= target * 1.05, `with time away: ${withAway.toFixed(1)} h against ${target} h`);
  assert.ok(without > withAway && without <= target * 1.2, `without time away: ${without.toFixed(1)} h`);
  // Hand play stays well ahead of skipping every bout (owner, Dec 17: "Hand play should still earn more than Auto, but
  // Auto should feel good"; lead's option B: the skip button never out-levels playing, full pay or not).
  assert.ok(allAuto > withAway * 2, `all skipped on Auto, never away: ${allAuto?.toFixed(1)} h`);
  // ...but it still gets there: measured 226.2 h on revision 5's costlier track (155.1 h on revision 4).
  assert.ok(allAuto <= 240, `all skipped on Auto reaches Level 30 within 240 h: ${allAuto?.toFixed(1)} h`);
});

function memoryStorage() {
  const map = new Map();
  return { map, getItem: (key) => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key) };
}
const saveCareer = (storage, data) => storage.setItem(CAREER_KEY, JSON.stringify({ checksum: crc32(JSON.stringify(data)), data }));
const storeOn = (storage) => createCareerStore({ storage: () => storage, now: () => new Date("2027-03-02T12:00:00Z"), random: () => 0.42 });

test("property: no level ever drops on load, and a career saved before the weights keeps every Merit counted", () => {
  const rng = new Rng(99);
  for (let trial = 0; trial < 40; trial += 1) {
    const level = 1 + Math.floor(rng.next() * 30);
    const entry = economy.levels[level - 1];
    const next = economy.levels[level]?.meritTotal ?? entry.meritTotal + 5000;
    const merit = entry.meritTotal + Math.floor(rng.next() * (next - entry.meritTotal));
    // A save from before this change: no meritOnly, the level and floor it held.
    const { meritOnly, ...old } = { ...fresh(trial), merit, levelFloor: level + (trial % 3 === 0 ? 1 : 0) };
    const before = economy.levelOf(old);
    const storage = memoryStorage();
    saveCareer(storage, old);
    const loaded = storeOn(storage).get().state;
    assert.ok(economy.levelOf(loaded) >= before, `level ${before} loaded as ${economy.levelOf(loaded)}`);
    assert.equal(loaded.merit, merit, "the level's Merit is kept as it was");
    assert.equal(loaded.meritOnly, 0);
  }
});

test("save codes and stored records carry Spare Merit; a damaged value reads as none", async () => {
  let state = fresh(11);
  state = base.applySparringSheet(state, { sheetId: "s", reports: [{ won: true }, { won: false }], day: DAY }).state;
  assert.ok(state.meritOnly > 0);
  const back = await parseCode(await exportCode(state));
  assert.equal(back.meritOnly, state.meritOnly);
  assert.equal(back.merit, state.merit);
  // A career moved to a costlier track carries its level credit (trackCredit) the same way, and it is never Merit.
  const credited = { ...state, trackCredit: 640 };
  const credit = await parseCode(await exportCode(credited));
  assert.equal(credit.trackCredit, 640);
  assert.equal(economy.lifetimeMerit(credit), economy.lifetimeMerit(credited));
  assert.equal(normalizeState({ ...state, trackCredit: -3 }).trackCredit, undefined, "a damaged value reads as none");
  assert.equal(normalizeState({ ...state, meritOnly: "lots" }).meritOnly, 0);
  assert.equal(normalizeState({ ...state, meritOnly: -5 }).meritOnly, 0);
});

test("merge rules: two devices keep the copy with the larger lifetime Merit (counted and Spare Merit together), never more than either earned, and never a lower level", () => {
  const base = fresh(21);
  const phone = economy.applySparringSheet(economy.applyMatchResult(base, receipt({ matchId: "p1" })).state, { sheetId: "phone", reports: [{ won: true }, { won: true }], day: DAY }).state;
  const laptop = economy.applyMatchResult(economy.applyMatchResult(base, receipt({ matchId: "l1" })).state, receipt({ matchId: "l2", result: "loss" })).state;
  const merged = economy.mergeCareers(phone, laptop);
  const richer = lifetime(phone) >= lifetime(laptop) ? phone : laptop;
  assert.equal(lifetime(merged), Math.max(lifetime(phone), lifetime(laptop)), "never more than either copy earned, never less than the larger");
  assert.deepEqual([merged.merit, merged.meritOnly], [richer.merit, richer.meritOnly], "the pair travels together");
  assert.ok(economy.levelOf(merged) >= Math.max(economy.levelOf(phone), economy.levelOf(laptop)));
  const swapped = economy.mergeCareers(laptop, phone);
  assert.equal(swapped.merit, merged.merit);
  assert.equal(swapped.meritOnly, merged.meritOnly);
  // Merging a copy with itself pays nothing twice.
  assert.equal(lifetime(economy.mergeCareers(phone, phone)), lifetime(phone));
});

// Code review of #544: level credit from a track move (trackCredit) travels with its copy's Merit, so a merge never
// keeps the losing copy's credit next to the winner's Merit, which would take Petty Cash away.
test("merge rules carry trackCredit with its copy: the merged lifetime Merit is the winner's, in either order", () => {
  const credited = { ...fresh(31), merit: 15_000, trackCredit: 7_466 };
  const plain = { ...fresh(31), merit: 20_000 };
  for (const [left, right] of [[credited, plain], [plain, credited]]) {
    const merged = economy.mergeCareers(left, right);
    assert.equal(lifetime(merged), 20_000, "the plain copy's 20,000 wins over the credited copy's 7,534");
    assert.equal(merged.trackCredit, undefined, "and no stale credit stays behind");
  }
  const richer = { ...fresh(31), merit: 30_000, trackCredit: 2_000 };
  for (const [left, right] of [[richer, plain], [plain, richer]]) {
    const merged = economy.mergeCareers(left, right);
    assert.equal(lifetime(merged), 28_000, "the credited copy wins, its credit with it");
    assert.equal(merged.trackCredit, 2_000);
  }
});

test("Petty Cash is filled by every Merit paid, counted or not", () => {
  const shop = createShop(shopJson, economy);
  const state = { ...fresh(), merit: 1000, meritOnly: 400 };
  assert.equal(shop.balance(state).earned, Math.floor(1400 * shopJson.currency.perMerit));
});

test("the payroll says in plain words what counted toward the level and what is Spare Merit", () => {
  const hand = pay(fresh(), {});
  assert.equal(clearanceSplitWords(hand).title, `All ${hand.merit} Merit counts toward your level`);
  const skipped = pay(fresh(), { control: { turns: 12, autoTurns: 4, unwatchedTurns: 4 } });
  const words = clearanceSplitWords(skipped);
  assert.equal(words.title, `${skipped.counted} toward your level · ${skipped.meritOnly} Spare Merit`);
  assert.match(words.detail, /Auto turns you skipped \(10%\)/);
  assert.match(words.detail, /still yours \(it fills Petty Cash\)/);
  assert.equal(clearanceSplitWords({ merit: 0, lines: [] }), null);
  assert.equal(meritOnlyNote({ meritOnly: 0 }), null);
  assert.equal(meritOnlyNote({ meritOnly: 1240 }), "+1,240 Spare Merit: yours to spend, not counted toward your level.");
  assert.equal(meritOnlyNote({ meritOnly: 1240 }, true), "+1,240 Spare Merit, not counted toward your level");
});

test("the payroll meter moves by the counted Merit only", () => {
  let state = fresh();
  state = { ...state, merit: 900 };
  const filed = base.applyMatchResult(state, receipt({ control: { turns: 12, autoTurns: 12, unwatchedTurns: 12 } }));
  const meritAfter = filed.state.merit;
  assert.equal(meritAfter - levelMeritOf(filed.payroll), 900);
  const input = { payroll: filed.payroll, meritAfter, before: economy.levelProgress(900), after: economy.levelProgress(meritAfter) };
  const beats = revealBeats(input);
  assert.equal(revealState(input, beats, 0).merit, 900);
  assert.equal(revealState(input, beats, beats.length).merit, meritAfter);
});

test("past today's full pay, watched Auto counts less the faster it is watched, so it never out-levels playing per minute at any speed", () => {
  const speeds = Object.keys(rules.watchedBySpeed).map(Number);
  assert.deepEqual(speeds.sort((a, b) => a - b), [1, 2, 4]);
  assert.equal(rules.watchedBySpeed["1"], rules.weights.watched);
  const hand = pay(fresh(), {});
  for (const speed of speeds) {
    const control = { turns: 12, autoTurns: 12, ...(speed > 1 ? { watchedSpeeds: { [speed]: 12 } } : {}) };
    const watched = pay(fresh(), { control });
    assert.equal(watched.merit, pay(fresh(), { control: { turns: 12, autoTurns: 12 } }).merit, "Merit paid is the same at every speed");
    // A bout watched at `speed` takes 1 / speed of the time: per minute it must still count less than playing it.
    assert.ok(watched.counted * speed < hand.counted, `${speed}x: ${watched.counted} x ${speed} >= ${hand.counted}`);
  }
  // A speed between the listed ones counts as the slower listed one; a mixed bout counts each turn at its own speed.
  const three = pay(fresh(), { control: { turns: 12, autoTurns: 12, watchedSpeeds: { 3: 12 } } });
  assert.equal(three.counted, pay(fresh(), { control: { turns: 12, autoTurns: 12, watchedSpeeds: { 2: 12 } } }).counted);
  const mixed = pay(fresh(), { control: { turns: 12, autoTurns: 6, watchedSpeeds: { 4: 3 } } });
  assert.ok(mixed.counted < pay(fresh(), { control: { turns: 12, autoTurns: 6 } }).counted);
  assert.match(clearanceSplitWords(mixed).detail, /Auto turns you watched at 4× \(25%\)/);
  assert.doesNotMatch(clearanceSplitWords(mixed).detail, /watched \(100%\)/, "Auto watched at 1x counts in full, so it is not listed as counting less");
  // A receipt's speeds are data: never more fast turns than watched Auto turns, and nonsense is dropped.
  const capped = base.applyMatchResult(fresh(), receipt({ control: { turns: 12, autoTurns: 4, unwatchedTurns: 1, watchedSpeeds: { 4: 9, x: 3, 1: 5 } } }));
  assert.deepEqual(capped.state.receipts.at(-1).control.watchedSpeeds, { 4: 3 });
});

test("property: past today's full pay, hand play out-levels watching every turn on Auto per minute, at 1x, 2x and 4x, however long the day", () => {
  for (const minutesPerDay of [20, 45, 120]) for (const autoSpeed of [1, 2, 4]) {
    const perMinute = (auto) => { const { trace } = simulate(base, { hours: 12, seed: 9, auto, session: { ...SESSION, minutesPerDay, autoSpeed } }); return trace.at(-1).merit / trace.at(-1).minutes; };
    assert.ok(perMinute("all") < perMinute("none"), `${minutesPerDay} min a day at ${autoSpeed}x`);
  }
});

test("the turn ledger records the speed Auto turns were watched at; unwatched turns are not fast-watched", () => {
  const marks = [
    { seat: 0, own: true, turn: 1, auto: false },
    { seat: 0, own: true, turn: 3, auto: true, speed: 2 },
    { seat: 0, own: false, turn: 4, auto: true, speed: 4 },
    { seat: 0, own: true, turn: 5, auto: true, speed: 4 },
    { seat: 0, own: true, turn: 7, auto: true },
    { seat: 0, own: true, turn: 9, auto: true, unwatched: true },
  ];
  assert.deepEqual(turnSplit(marks, 0), { turns: 5, autoTurns: 4, unwatchedTurns: 1, watchedSpeeds: { 4: 2 } }, "the window at turn 4 belongs to turn 3, so that turn was watched at 4x");
  assert.deepEqual(turnSplit(marks.slice(0, 1), 0), { turns: 1, autoTurns: 0 });
});

test("a career saved on the Dec 11 track keeps its level, its share of the way where the track allows, and every Merit it earned", () => {
  const old = packs.levelTrack.previousRevisions.find((entry) => entry.revision === 2).meritTotals;
  const rng = new Rng(267);
  for (let trial = 0; trial < 60; trial += 1) {
    const level = 1 + Math.floor(rng.next() * 30);
    const low = old[level - 1];
    const high = old[level] ?? low + 6500;
    const merit = low + Math.floor(rng.next() * (high - low));
    const claimedLevels = old.map((total, index) => (merit >= total ? index + 1 : null)).filter(Boolean);
    const saved = { ...fresh(trial), curveRevision: 2, merit, meritOnly: trial % 4 ? 0 : 120, claimedLevels, levelFloor: level };
    delete saved.meritOnly;
    if (trial % 4 === 0) saved.meritOnly = 120;
    const storage = memoryStorage();
    saveCareer(storage, saved);
    const loaded = storeOn(storage).get().state;
    assert.equal(loaded.curveRevision, economy.curveRevision);
    assert.equal(economy.levelOf(loaded), level, `level ${level} stays level ${level}`);
    assert.equal(lifetime(loaded), merit + (saved.meritOnly ?? 0), "no Merit is lost: what the new track does not need is Spare Merit");
    if (level < 30) {
      // The same share of the way on the new track, however much more it needs: level progress is a measure, and what
      // the career did not earn is level credit, never Merit (engine/economy/migrations.mjs).
      const share = (merit - low) / (high - low);
      const progress = economy.progressOf(loaded);
      assert.ok(Math.abs(progress.into / progress.span - share) < 0.01, `share ${share.toFixed(3)} kept`);
    }
    // Written back once: a second load changes nothing.
    assert.deepEqual(storeOn(storage).get().state.merit, loaded.merit);
  }
});

test("the effort bonus pays for effort: Auto turns finished unwatched earn none of it (earnRules.autoPlay.unwatchedEffortShare)", () => {
  assert.equal(packs.earnRules.autoPlay.unwatchedEffortShare, 0);
  // On the Ladder's event kind (field-test); Story's Auto keeps the whole bonus (earnRules.autoPlay.handRateEvents).
  const effort = (control, event = "field-test") => pay(fresh(), { event, ...(control ? { control } : {}) }).lines.find((line) => line.id === "effort");
  const hand = effort();
  assert.equal(hand.merit, Math.round(100 * (packs.earnRules.eventMeritMultipliers["field-test"] - 1)), "played by hand: the full bonus");
  assert.equal(hand.rate, undefined);
  const watched = effort({ turns: 8, autoTurns: 8 });
  assert.ok(watched.merit > 0 && watched.rate === undefined, "Auto turns watched keep it (at the Auto share like every line)");
  const skipped = effort({ turns: 8, autoTurns: 8, unwatchedTurns: 8 });
  assert.equal(skipped.merit, 0);
  assert.equal(skipped.rate, 0);
  const half = effort({ turns: 8, autoTurns: 4, unwatchedTurns: 4 });
  assert.equal(half.rate, 0.5);
  const story = effort({ turns: 8, autoTurns: 8, unwatchedTurns: 8 }, "saga");
  assert.equal(story.merit, effort(null, "saga").merit, "a Story fight skipped keeps the whole bonus");
  assert.equal(story.rate, undefined);
});

// Owner, Dec 13, wanted Story just under the Ladder an hour. Owner, Dec 22 ("I like auto battle because I like to pay
// attention to the story, which if I do that then I get severely penalized") overrides that for Story's Auto: watched
// Story pays as by hand (earnRules.autoPlay.handRateEvents), so at the typical Auto mix Story levels a little faster
// than the Ladder. The lead accepted up to 1.10x over the measure's seeds, bounded at 1.11x for seed noise (review of
// #404): Story is finite content. Measured 913.1 against 828.75 (1.102x).
// By hand, Story and the Ladder are held to the same bound: the Hands-on bonus is a share of each bout's own pay, so
// Story's richer bouts edge the Ladder by hand (measured 1745 against 1684 at seed 11, 1.036x; docs/decisions/
// story-auto-pays-as-hand.md).
test("Story Mode levels near the Corporate Ladder an hour: at most 1.11x at the typical mix over the measure's seeds", async () => {
  const { modeRate, SEEDS } = await import("../../scripts/measure/progression-measure.mjs");
  const mean = (mode, auto) => SEEDS.reduce((sum, seed) => sum + modeRate(economy, mode, { auto, seed }), 0) / SEEDS.length;
  const typical = { story: mean("story", null), ladder: mean("ladder", null) };
  assert.ok(typical.story <= typical.ladder * 1.11, `typical: Story ${typical.story.toFixed(0)} vs Ladder ${typical.ladder.toFixed(0)} an hour`);
  assert.ok(typical.story >= typical.ladder * 0.9, `typical: Story ${typical.story.toFixed(0)} is within 10% of the Ladder's ${typical.ladder.toFixed(0)}`);
  const byHand = { story: modeRate(economy, "story", { auto: "none" }), ladder: modeRate(economy, "ladder", { auto: "none" }) };
  assert.ok(byHand.story <= byHand.ladder * 1.11, `by hand at seed 11: Story ${byHand.story} vs Ladder ${byHand.ladder}`);
});

test("the effort bonus kept for attended turns is never charged to the Timesheet or weighted as unwatched (Codex, PR #62)", () => {
  // A Certified Ladder win, 4 turns by hand and 4 Auto turns skipped: the bonus for the 4 attended turns.
  const control = { turns: 8, autoTurns: 4, unwatchedTurns: 4 };
  const bout = (index) => receipt({ matchId: `effort-${index}`, mode: "quick-duel", event: "field-test", control });
  const effortOf = (payroll) => payroll.lines.find((line) => line.id === "effort");
  const empty = base.applyMatchResult(fresh(), bout(0)).payroll;
  let state = fresh();
  // Fill the day's Timesheet room for skipped Auto turns with bouts handed to Auto and skipped.
  for (let index = 0; index < 200; index += 1) state = base.applyMatchResult(state, receipt({ matchId: `fill-${index}`, event: "field-test", control: { turns: 8, autoTurns: 8, unwatchedTurns: 8 } })).state;
  const full = base.applyMatchResult(state, bout(1)).payroll;
  assert.ok(full.lines.some((line) => line.id === "timesheet" && line.short > 0), "the Timesheet is full");
  assert.ok(effortOf(empty).merit > 0);
  assert.equal(effortOf(full).merit, effortOf(empty).merit, "the same effort bonus whatever the Timesheet holds");
  assert.ok(effortOf(full).counted >= effortOf(full).merit * rules.weights.watched, "counted as attended play, not as unwatched");
  // Story (earnRules.autoPlay.handRateEvents, owner Dec 22): the whole bonus is paid, skipped turns included, and the
  // attended half of it counts as attended play; only the skipped half counts at the unwatched weight.
  const story = base.applyMatchResult(fresh(), receipt({ matchId: "effort-story", event: "saga", control })).payroll;
  const handStory = base.applyMatchResult(fresh(), receipt({ matchId: "effort-story-hand", event: "saga" })).payroll;
  assert.equal(effortOf(story).merit, effortOf(handStory).merit, "Story's Auto keeps the whole bonus");
  assert.ok(effortOf(story).counted >= Math.floor(effortOf(story).merit / 2));
});

// Lead, Dec 22 (delegated by the owner): "an hour watched levels you as fast as an hour played." Story's Auto pays every
// line in full at any speed (earnRules.autoPlay.handRateEvents); its level credit follows the time it took
// (handRateWatchedBySpeed), so Story watched at 1x counts in full and 2x or 4x level within 5% of Story by hand an hour.
test("Story watched on Auto: 1x counts in full, and an hour at 2x or 4x levels within 5% of an hour by hand", async () => {
  const { modeRates } = await import("../../scripts/measure/progression-measure.mjs");
  const watched = { turns: 8, autoTurns: 8 };
  const hand = pay(fresh(), { event: "saga" });
  const atOne = pay(fresh(), { event: "saga", control: watched });
  assert.deepEqual([atOne.merit, atOne.counted], [hand.merit, hand.counted], "1x: full Merit and full level credit");
  const byHand = modeRates(base, "story", { auto: "none" }).counted;
  for (const autoSpeed of [2, 4]) {
    const atSpeed = pay(fresh(), { event: "saga", control: { ...watched, watchedSpeeds: { [autoSpeed]: 8 } } });
    assert.equal(atSpeed.merit, hand.merit, `${autoSpeed}x pays full Merit`);
    const perHour = modeRates(base, "story", { auto: "all", session: { ...SESSION, autoSpeed } }).counted;
    assert.ok(Math.abs(perHour - byHand) <= byHand * 0.05, `${autoSpeed}x: ${perHour} an hour against ${byHand} by hand`);
  }
});
