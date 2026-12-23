// Every way a bout finishes without its player watching is charged to the Timesheet (docs/proposals/progression-plan.md
// §3.4), on the paths main added after the Timesheet was built: the floating bout-reel pop-up (app/mat/live-bout.ts) with
// its Skip to result, a hidden tab finished at once, and a reload that finishes an unattended save at boot. A bout
// watched in the pop-up at its pace is watched: nothing is charged. Ladder auto-battles (whose reel has "Skip to the
// end") are charged in full as ladder-auto, and offline sparring only runs while its mode is open.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { loadEconomy } from "../../scripts/lib/economy-inputs.mjs";
import { EngineSession } from "../../app/mat/engine-session.ts";
import { LiveBout } from "../../app/mat/live-bout.ts";
import { DUEL_SAVE_KEY, finishSavedDuel } from "../../app/mat/auto-runner.ts";
import { fileFinishedMatch } from "../../app/result/match-filing.ts";
import { resultIdOf } from "../../app/result/result-id.ts";
import { matchReceipt } from "../../app/career/career-match.ts";
import { accrueNow, sheetToPlay, AWAY_RULES } from "../../app/career/away.ts";

const readJson = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const packs = readJson("../../content/packs.json");
const cards = readJson("../../app/data/cards.json").cards;
const modes = readJson("../../content/modes.json").modes;
const economy = loadEconomy({ packs, stamps: null });
const DAY = "2026-12-12";
const fighters = cards.filter((card) => card.cardType === "Character").map((card) => card.catalogId);

function memoryStorage() {
  const map = new Map();
  return { map, getItem: (key) => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key) };
}

/** A clock the test moves by hand (the pop-up's pacing and its hidden-tab grace timer). */
function fakeClock() {
  let now = 0;
  let serial = 0;
  const due = new Map();
  return {
    schedule: (run, ms) => { serial += 1; due.set(serial, { at: now + Math.max(0, ms), run, serial }); return serial; },
    cancel: (handle) => { due.delete(handle); },
    now: () => now,
    advance(ms) {
      const end = now + ms;
      for (;;) {
        const next = [...due.values()].filter((timer) => timer.at <= end).sort((a, b) => a.at - b.at || a.serial - b.serial)[0];
        if (!next) break;
        due.delete(next.serial);
        now = next.at;
        next.run();
      }
      now = end;
    },
    drain(limit = 200000) {
      for (let guard = 0; guard < limit && due.size; guard += 1) this.advance(Math.min(...[...due.values()].map((timer) => timer.at)) - now);
    },
  };
}

/** A career that files each finished match through the real economy, as the browser's careerStore does. */
function careerFiler(storage) {
  let state = economy.newCareer({ profileId: "unwatched", createdAt: "2026-12-12T09:00:00Z", rngSeed: 5 });
  const payrolls = [];
  const deps = {
    storage,
    recordResult: (session) => {
      const receipt = matchReceipt(session);
      const paid = economy.applyMatchResult(state, { ...receipt, day: DAY, at: null });
      state = paid.state;
      payrolls.push(paid.payroll);
      return paid.payroll;
    },
    recordForge: () => {},
    recordPersonnel: () => {},
    fileDaily: () => true,
  };
  return { deps, payrolls, state: () => state, file: (session) => fileFinishedMatch(session, deps) };
}

function popUp({ hidden = () => false } = {}) {
  const clock = fakeClock();
  const storage = memoryStorage();
  const career = careerFiler(storage);
  const bout = new LiveBout({ clock, storage, visit: memoryStorage(), hidden, file: career.file, announceLive: () => {}, readSpeed: () => 1, writeSpeed: () => {} });
  return { clock, storage, career, bout };
}

/** A career match a person starts, then hands to Auto mid-bout (the mat's state when the player leaves it). */
function handedToAuto(seed, played = 20) {
  EngineSession.cardPoolSource = () => null;
  EngineSession.careerSource = () => true;
  const session = new EngineSession({ mode: "quick-duel", seed, fighters: [fighters[3], fighters[7]], humanSeats: [0], rulesVersion: "test", difficulty: "certified", career: true });
  for (let guard = 0; guard < 2000 && session.decisions.length < played && !session.over; guard += 1) {
    if (!session.personToAct()) { session.stepBots({ maxSteps: 1 }); continue; }
    if (session.game.pendingChoice) session.choose(session.game.defaultChoice().optionId);
    else session.act(session.game.defaultAction(session.legalFor(0)));
  }
  session.setController(0, { kind: "auto", style: "balanced" });
  return session;
}

const timesheetLine = (payroll) => payroll.lines.find((line) => line.id === "timesheet");
const autoShare = (payroll) => payroll.lines.find((line) => line.id === "auto-share");

test("pop-up, watched at its pace: Auto's turns are watched and nothing is charged to the Timesheet", () => {
  const { bout, clock, career } = popUp();
  const session = handedToAuto(83);
  assert.equal(bout.adopt(session, "leave"), true);
  clock.drain();
  assert.equal(bout.snapshot().status, "finished");
  const split = session.turnSplit();
  assert.ok(split.autoTurns > 0, "Auto played turns");
  assert.equal(split.unwatchedTurns, undefined, "every one of them before the player's eyes");
  const [payroll] = career.payrolls;
  assert.ok(payroll.merit > 0);
  assert.equal(timesheetLine(payroll), undefined, "watched Auto is never charged");
  assert.equal(autoShare(payroll).unwatchedTurns, undefined);
});

test("pop-up, Skip to result: the turns Auto finished at once are unwatched and charged to the Timesheet", () => {
  const { bout, clock, career } = popUp();
  const session = handedToAuto(91);
  bout.adopt(session, "back");
  clock.advance(4000);
  bout.skip();
  assert.equal(bout.snapshot().status, "finished");
  const split = session.turnSplit();
  assert.ok(split.unwatchedTurns > 0 && split.unwatchedTurns <= split.autoTurns, JSON.stringify(split));
  const [payroll] = career.payrolls;
  const line = timesheetLine(payroll);
  assert.equal(line.source, "unwatched");
  assert.ok(line.asked > 0 && line.charged === line.asked, "charged while the Timesheet has room");
  assert.equal(career.state().timesheet.bySource.unwatched, line.charged);
  assert.equal(career.state().receipts.at(-1).control.unwatchedTurns, split.unwatchedTurns);
});

test("pop-up, hidden tab: a bout finished at once while the page is away is charged as unwatched", () => {
  let hidden = false;
  const { bout, clock, career } = popUp({ hidden: () => hidden });
  const session = handedToAuto(66);
  bout.adopt(session, "leave");
  clock.advance(2000);
  hidden = true;
  bout.pageHidden(clock.now());
  clock.advance(3000);
  assert.equal(bout.snapshot().status, "finished");
  assert.equal(bout.snapshot().endedAway, true);
  assert.ok(session.turnSplit().unwatchedTurns > 0);
  assert.equal(timesheetLine(career.payrolls[0]).source, "unwatched");
});

test("reload or a closed app: an unattended save finished at boot is charged as unwatched", () => {
  const { bout, clock, storage, career } = popUp();
  const session = handedToAuto(73);
  bout.adopt(session, "leave");
  clock.advance(3000);
  const saved = JSON.parse(storage.getItem(DUEL_SAVE_KEY));
  storage.setItem(DUEL_SAVE_KEY, JSON.stringify({ ...saved, unattended: true }));
  const finished = finishSavedDuel(storage, career.file);
  assert.ok(finished?.filed?.payroll, "filed at boot");
  const payroll = finished.filed.payroll;
  assert.equal(timesheetLine(payroll).source, "unwatched");
  assert.ok(autoShare(payroll).unwatchedTurns > 0);
  // The decisions the pop-up played before the reload were watched; only those finished at boot are charged.
  assert.ok(autoShare(payroll).unwatchedTurns <= autoShare(payroll).autoTurns);
});

test("a reload that picks the pop-up up again plays on at its pace: still watched", () => {
  const first = popUp();
  first.bout.adopt(handedToAuto(75), "leave");
  first.clock.advance(3000);
  const saved = JSON.parse(first.storage.getItem(DUEL_SAVE_KEY));
  const reloaded = popUp();
  assert.equal(reloaded.bout.resumeSaved(saved), true);
  const live = reloaded.bout.live;
  reloaded.clock.drain();
  assert.equal(live.turnSplit().unwatchedTurns, undefined);
  assert.equal(timesheetLine(reloaded.career.payrolls[0]), undefined);
});

test("farming: Rematch, hand it to the pop-up, Skip, all day long pays at most the Timesheet for the skipped turns", () => {
  const storage = memoryStorage();
  const career = careerFiler(storage);
  let skippedPart = 0;
  for (let index = 0; index < 60; index += 1) {
    const clock = fakeClock();
    const bout = new LiveBout({ clock, storage, visit: memoryStorage(), hidden: () => false, file: career.file, announceLive: () => {}, readSpeed: () => 1, writeSpeed: () => {} });
    const session = handedToAuto(200 + index, 0);
    assert.equal(bout.adopt(session, "leave"), true);
    bout.skip();
    assert.equal(resultIdOf(session) !== "", true);
    skippedPart += timesheetLine(career.payrolls.at(-1))?.charged ?? 0;
  }
  const status = economy.timesheet(career.state(), DAY);
  assert.ok(skippedPart <= packs.earnRules.timesheet.dailyMerit, `${skippedPart} Merit charged in a day`);
  assert.equal(status.bySource.unwatched, skippedPart);
  assert.ok(career.payrolls.slice(-10).every((payroll) => timesheetLine(payroll).charged === 0), "once the Timesheet is full, skipped bouts pay nothing more");
});

test("the Ladder's auto-battle (its reel has Skip to the end) is charged in full as ladder-auto, filed before the reel plays", () => {
  EngineSession.cardPoolSource = () => null;
  EngineSession.careerSource = () => true;
  const session = new EngineSession({ mode: "quick-duel", seed: 17, fighters: [fighters[1], fighters[5]], humanSeats: [0], rulesVersion: "test", difficulty: "certified", career: true });
  session.setController(0, { kind: "auto", style: "balanced" });
  session.runToEnd();
  const receipt = matchReceipt(session, { auto: true });
  assert.equal(receipt.table, "auto-battle");
  const paid = economy.applyMatchResult(economy.newCareer({ profileId: "ladder", createdAt: "2026-12-12T09:00:00Z", rngSeed: 3 }), { ...receipt, day: DAY, at: null }).payroll;
  const line = timesheetLine(paid);
  assert.deepEqual([line.source, line.charged], ["ladder-auto", paid.merit]);
});

test("mode unlocks: sparring names an open-from-the-start mode, and a sealed one accrues Paid Time Off but no reports", () => {
  const mode = modes.find((entry) => entry.id === AWAY_RULES.mode);
  assert.ok(mode, "content/away.json names a mode in content/modes.json");
  assert.equal(economy.modeUnlockLevel(AWAY_RULES.mode) ?? 1, 1, "the Corporate Ladder is open from the start, so sparring is too");
  const HOUR = 3600_000;
  const run = (open) => {
    const storage = memoryStorage();
    let now = Date.UTC(2026, 11, 12, 8);
    let credited = 0;
    const deps = {
      storage, now: () => now, sparringOpen: () => open,
      career: { profileId: () => "p", creditPaidTimeOff: (hours) => { credited += hours * 10; return hours * 10; }, paidTimeOff: () => ({ bank: credited, cap: 720, perHour: 10, bonus: 0.5 }), recordSparringSheet: () => ({ payroll: { merit: 0, lines: [] }, perReport: [] }), timesheet: () => null },
      roster: () => fighters.slice(0, 6), owned: () => [fighters[0]], lastFighter: () => fighters[0], style: () => "balanced", edition: () => "first-printing",
    };
    accrueNow(deps);
    now += 5 * HOUR;
    const back = accrueNow(deps);
    return { back, sheet: sheetToPlay(deps), credited };
  };
  const open = run(true);
  assert.deepEqual([open.back.reports, open.back.pto > 0, Boolean(open.sheet)], [5, true, true]);
  const sealed = run(false);
  assert.deepEqual([sealed.back.reports, sealed.back.pto > 0, sealed.sheet], [0, true, null], "Paid Time Off still banks; no sparring");
});

test("Auto watched faster than 1x is recorded by speed (decision 268): the session reads the shared auto-speed setting", () => {
  const session = handedToAuto(83);
  session.watchSpeed = () => 4;
  for (let guard = 0; guard < 3000 && !session.over && !session.personToAct(); guard += 1) session.stepBots({ maxSteps: 1 });
  assert.ok(session.over);
  const split = session.turnSplit();
  assert.ok(split.autoTurns > 0);
  assert.deepEqual(split.watchedSpeeds, { 4: split.autoTurns }, "every Auto turn was watched at 4x");
  const quick = handedToAuto(83);
  quick.watchSpeed = () => 4;
  quick.runToEnd();
  assert.equal(quick.turnSplit().watchedSpeeds, undefined, "turns finished unwatched are not watched at any speed");
});

test("a reload keeps how Auto's turns were seen: watched at 4x, switched to 1x and reloaded, the 4x turns stay 4x (decision 268)", () => {
  // Seed 96 (re-recorded from 83 when new sessions moved to the Second Printing): a match that outlasts the 4x stretch.
  const session = handedToAuto(96);
  session.watchSpeed = () => 4;
  const startTurns = session.turnSplit().turns;
  for (let guard = 0; guard < 3000 && !session.over && session.turnSplit().turns < startTurns + 4; guard += 1) session.stepBots({ maxSteps: 1 });
  session.watchSpeed = () => 1;
  const before = session.turnSplit();
  assert.ok(before.watchedSpeeds?.[4] > 0, JSON.stringify(before));
  const saved = JSON.parse(JSON.stringify(session.save()));
  assert.ok(Object.values(saved.watched.speeds).every((speed) => speed === 4));
  const restored = EngineSession.restore(saved);
  restored.watchSpeed = () => 1;
  assert.deepEqual(restored.turnSplit(), before, "replayed as recorded, not at the speed set now");
  for (let guard = 0; guard < 3000 && !restored.over && !restored.personToAct(); guard += 1) restored.stepBots({ maxSteps: 1 });
  const after = restored.turnSplit();
  assert.ok(after.watchedSpeeds[4] >= before.watchedSpeeds[4], "the 4x turns are still counted at 4x");
  assert.ok(after.autoTurns > (after.watchedSpeeds[4] ?? 0), "turns played after the switch count at 1x");
  // Turns finished unwatched stay unwatched across a reload, and a damaged record replays as watched at 1x.
  const skipped = handedToAuto(91);
  skipped.watchSpeed = () => 2;
  skipped.runToEnd();
  assert.deepEqual(EngineSession.restore(JSON.parse(JSON.stringify(skipped.save()))).turnSplit(), skipped.turnSplit());
  const damaged = EngineSession.restore({ ...saved, watched: { speeds: { 0: 3, "-1": 4, 99999: 4, x: 2 }, unwatched: ["a", 99999] } });
  assert.equal(damaged.turnSplit().watchedSpeeds, undefined);
  assert.equal(damaged.turnSplit().unwatchedTurns, undefined);
});
