// What a win pays, before Fight (app/result/win-pay.ts; lead, Dec 23, from Bug hunt's smoke: a Job Board card said
// "50 Merit" and the result paid +148). These pin, by behaviour, that the line before the fight is the pay the result
// then adds up: the same receipt through the same door, and the fee filed the way the board files it.
import assert from "node:assert/strict";
import test from "node:test";
import { createCareerStore } from "../../app/career/career.ts";
import { forecastWinPay, quickDuelWin, winPartsWords, winPayLine, winPayOf, winPayWords } from "../../app/result/win-pay.ts";
import { setupReceipt } from "../../app/career/career-match.ts";
import { matSetup } from "../../app/mat/mat-session.ts";
import { contractSetup } from "../../app/today/job-bout.ts";
import { dailyLaunchRequest } from "../../app/today/daily-launch-request.ts";
import { dailyChallenge } from "../../app/today/daily-challenge.ts";
import jobBoard from "../../content/job-board.json" with { type: "json" };
import packs from "../../content/packs.json" with { type: "json" };

const NOW = new Date("2026-12-14T15:00:00Z");
const DAY = "2026-12-14";
function memoryStorage() {
  const map = new Map();
  return { getItem: (key) => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key) };
}
const careerOn = () => createCareerStore({ storage: () => memoryStorage(), now: () => NOW, random: () => 0.42 });
const contract = jobBoard.contracts[0];
const jobLaunch = () => ({ mode: "quick-duel", ...contractSetup(DAY, contract, "DDB-CHR-CORE-001") });
const fee = { day: DAY, contractId: contract.id, tier: contract.tier };
/** The win the forecast assumes, filed for real: the same receipt the mat files, then the fee as the board files it. */
function fileWin(store, launch, control = null) {
  const setup = { ...matSetup(launch, { rulesVersion: "", table: {}, difficulty: launch.difficulty }), ...(launch.career ? { career: true } : {}) };
  const receipt = { ...setupReceipt(setup), played: {}, ...(control ? { control } : {}), result: "win", rounds: packs.earnRules.eligibility.minimumCompletedRounds, promotions: 0, opponents: 1 };
  return { match: store.fileResult(receipt), fee: launch.event?.kind === "contract" ? store.recordContract({ ...fee, ...(control ? { control } : {}) }) : null };
}

test("the words: the total, then the fee and the bout's own pay", () => {
  assert.equal(winPayWords({ merit: 148, fee: 50 }), "about 148 Merit (50 fee + 98 bout pay)");
  assert.equal(winPayWords({ merit: 148, fee: 50 }, false), "148 Merit (50 fee + 98 bout pay)");
  assert.equal(winPayWords({ merit: 1240, fee: 0 }), "about 1,240 Merit");
  assert.deepEqual(winPayOf(null, { eligible: false, merit: 50 }), { merit: 0, fee: 0, handsOn: 0, parts: [] }, "a fee not paid is not counted");
});

test("a Job Board win: the forecast before Fight is what filing that win pays, by hand and watched on Auto", () => {
  for (const control of [null, { turns: 8, autoTurns: 8 }]) {
    const store = careerOn();
    if (store.get().status !== "career") return assert.fail("the test store holds a career");
    const forecast = forecastWinPay(jobLaunch(), fee, control, store);
    assert.ok(forecast.fee > 0 && forecast.merit > forecast.fee, `${JSON.stringify(control)}: the fee and the bout's pay`);
    const filed = fileWin(store, jobLaunch(), control);
    assert.deepEqual(winPayOf(filed.match, filed.fee), forecast, `${JSON.stringify(control)}: the result adds up to the forecast`);
  }
  // The full pay first, as Auto you watch earns it; playing it yourself is the Hands-on bonus on top (owner: Auto never
  // reads as second-class).
  const store = careerOn();
  const watched = forecastWinPay(jobLaunch(), fee, { turns: 8, autoTurns: 8 }, store);
  const hand = forecastWinPay(jobLaunch(), fee, null, store);
  assert.ok(hand.handsOn > 0 && watched.handsOn === 0, "the bonus is the hand win's own Hands-on line");
  assert.equal(winPayLine(jobLaunch(), fee, store), `A win pays ${winPayWords(watched)}. Play it yourself for a Hands-on bonus of about +${hand.handsOn.toLocaleString("en-US")}.`);
  assert.match(winPayLine(jobLaunch(), fee, store), /^A win pays about [\d,]+ Merit \([\d,]+ fee \+ [\d,]+ bout pay\)\. Play it yourself for a Hands-on bonus of about \+[\d,]+\.$/);
});

test("the Daily Bout: no fee, the match's own pay, and nothing without a career", () => {
  const launch = dailyLaunchRequest(dailyChallenge(20800), false, "#today/daily", (_activity, table) => table);
  const store = careerOn();
  const forecast = forecastWinPay(launch, null, null, store);
  assert.ok(forecast.merit > 0);
  assert.equal(forecast.fee, 0);
  assert.match(winPayLine(launch, null, store), /^A win pays about [\d,]+ Merit\. Play it yourself for a Hands-on bonus of about \+[\d,]+\.$/);
  const noCareer = { get: () => ({ status: "unavailable", state: null }), forecastResult: () => assert.fail("no door is asked without a career") };
  assert.equal(winPayLine(launch, null, noCareer), null);
});

test("Quick Duel's setup: an ordinary career table's win, forecast as the result files it; Open Dojo forecasts nothing", () => {
  const launch = { mode: "quick-duel", fighterId: "DDB-CHR-CORE-001", opponentId: "DDB-CHR-CORE-006", difficulty: "certified", career: true };
  for (const control of [null, { turns: 8, autoTurns: 8 }]) {
    const store = careerOn();
    const forecast = forecastWinPay(launch, null, control, store);
    assert.ok(forecast.merit > 0 && forecast.fee === 0);
    const filed = fileWin(store, launch, control);
    assert.deepEqual(winPayOf(filed.match, null), forecast, `${JSON.stringify(control)}: the result adds up to the forecast`);
  }
  assert.match(winPayLine(launch, null, careerOn()), /^A win pays about [\d,]+ Merit\. Play it yourself for a Hands-on bonus of about \+[\d,]+\.$/);
  assert.equal(winPayLine({ ...launch, career: false }, null, careerOn()), null, "a table that is not a career's pays nothing, so says nothing");
});

// The UX desk on #603 (lead, Dec 23): one number for a win. The setup's Win row shows the figure its line names, with
// the parts it adds up from in small words.
test("Quick Duel's setup names one figure for a win, and the parts it adds up from", () => {
  const win = quickDuelWin("DDB-CHR-CORE-001", "certified", careerOn());
  assert.match(win.line, new RegExp(`^A win pays about ${win.pay.merit.toLocaleString("en-US")} Merit\\.`), "the line names the pay the row shows");
  assert.equal(win.pay.parts.reduce((sum, part) => sum + part.merit, 0), win.pay.merit - win.pay.handsOn);
  assert.equal(win.pay.parts[0].label, "Match won", "the result slip's name for the win");
  assert.equal(win.parts, win.pay.parts.length > 1 ? win.pay.parts.map((part) => `${part.merit.toLocaleString("en-US")} ${part.label[0].toLowerCase()}${part.label.slice(1)}`).join(" + ") : null);
  assert.equal(winPartsWords({ merit: 150, handsOn: 0, parts: [{ label: "Match won", merit: 100 }, { label: "First win of the day", merit: 50 }] }), "100 match won + 50 first win of the day");
  assert.equal(winPartsWords({ merit: 120, handsOn: 0, parts: [{ label: "Match won", merit: 100 }, { label: "First win of the day", merit: 50 }] }), null, "parts that do not add up to the pay are not named");
  assert.equal(winPartsWords({ merit: 100, handsOn: 0, parts: [{ label: "Match won", merit: 100 }] }), null, "one part needs no sum");
});

test("a win's forecast draws no random number (the Play page shows it as it renders, before the duel deals)", () => {
  const store = careerOn();
  const random = Math.random;
  let draws = 0;
  Math.random = () => { draws += 1; return random(); };
  try {
    quickDuelWin("DDB-CHR-CORE-001", "certified", store);
    forecastWinPay(jobLaunch(), fee, null, store);
  } finally {
    Math.random = random;
  }
  assert.equal(draws, 0, "forecasting a win's pay drew from Math.random");
});
