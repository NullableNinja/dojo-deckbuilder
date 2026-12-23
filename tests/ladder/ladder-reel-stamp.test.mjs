// Design study W2-12: the "+N Merit" stamp on the Ladder reel's finished frame. The reel files its bout only when it
// closes (Take over stays open until then), so at the finish the stamp asks the reward door what that filing will pay
// (careerStore.forecastResult: the door's own gates, nothing written). These pin, by behaviour, that the forecast is
// the filing's amount through every gate, and what the report says when another filing lands while the reel is open.
import assert from "node:assert/strict";
import test from "node:test";
import { createCareerStore } from "../../app/career/career.ts";
import { filedMeritStamp, ladderFiling, reelMeritStamp, reelStampChanged, reelStampWords } from "../../app/ladder/ladder-merit-stamp.ts";

const NOW = new Date("2026-12-14T15:00:00Z");
function memoryStorage() {
  const map = new Map();
  return { getItem: (key) => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key) };
}
const storeOn = (storage = memoryStorage()) => createCareerStore({ storage: () => storage, now: () => NOW, random: () => 0.42 });
const receipt = (overrides = {}) => ({ matchId: "ladder-1", mode: "quick-duel", table: "auto-battle", event: "field-test", result: "win", rounds: 6, difficulty: "certified", promotions: 0, opponents: 1, ...overrides });
const VERDICTS = [{ watched: true, speed: 1 }, { watched: true, speed: 2 }, { watched: false, speed: 1 }, { watched: false, speed: 2 }];
const meritOf = (payroll) => filedMeritStamp(payroll);

test("a watched reel files as ladder-watched at its speed; anything else as ladder-auto at normal speed", () => {
  assert.deepEqual(ladderFiling({ watched: true, speed: 2 }), { source: "ladder-watched", speed: 2 });
  assert.deepEqual(ladderFiling({ watched: false, speed: 2 }), { source: "ladder-auto", speed: 1 });
});

test("the reel's stamp is the Merit its filing then pays, for every verdict and result", () => {
  for (const seen of VERDICTS) for (const result of ["win", "loss"]) {
    const store = storeOn();
    const bout = receipt({ result, matchId: `ladder-${result}-${seen.watched}-${seen.speed}` });
    const stamp = reelMeritStamp(store, bout, seen);
    const { source, speed } = ladderFiling(seen);
    assert.equal(stamp, meritOf(store.fileResult(bout, source, { speed })), `${result}, ${JSON.stringify(seen)}`);
  }
});

test("forecastResult runs the door's gates: an id already paid forecasts nothing, as fileResult then files nothing", () => {
  const store = storeOn();
  const first = receipt({ matchId: "ladder-again" });
  assert.ok(meritOf(store.fileResult(first, "ladder-auto")) > 0);
  for (let index = 0; index < 120; index += 1) store.fileResult(receipt({ matchId: `ladder-other-${index}` }), "ladder-watched");
  const forecast = store.forecastResult(first, "ladder-auto");
  const filed = store.fileResult(first, "ladder-auto");
  assert.equal(forecast.reason, "already-paid");
  assert.equal(filed.reason, "already-paid");
  assert.equal(reelMeritStamp(store, first, { watched: false, speed: 1 }), null, "no stamp for a bout that will not be paid");
});

test("forecastResult runs the door's gates: off the clock and no career pay nothing, as fileResult files nothing", () => {
  const store = storeOn();
  const grudge = receipt({ matchId: "ladder-grudge", event: "ladder-grudge" });
  assert.deepEqual(store.forecastResult(grudge, "ladder-auto"), store.fileResult(grudge, "ladder-auto"));
  assert.equal(store.forecastResult(grudge, "ladder-auto").reason, "off-the-clock");
  const blocked = createCareerStore({ storage: () => null, now: () => NOW, random: () => 0.42 });
  assert.deepEqual(blocked.forecastResult(receipt(), "ladder-auto"), blocked.fileResult(receipt(), "ladder-auto"));
});

test("forecastResult writes nothing: no storage write, and the career is unchanged", () => {
  const storage = memoryStorage();
  let writes = 0;
  const counted = { ...storage, setItem: (key, value) => { writes += 1; storage.setItem(key, value); } };
  const store = storeOn(counted);
  store.fileResult(receipt({ matchId: "ladder-before" }), "ladder-auto");
  const before = { writes, state: JSON.stringify(store.get().state) };
  store.forecastResult(receipt({ matchId: "ladder-after" }), "ladder-auto");
  assert.equal(writes, before.writes, "no storage write");
  assert.equal(JSON.stringify(store.get().state), before.state, "the career is unchanged");
});

test("bout after bout through a day, the stamp equals the filed Merit, including as the Ladder room runs out", () => {
  const store = storeOn();
  let paidLess = 0;
  for (let index = 0; index < 100; index += 1) {
    const bout = receipt({ matchId: `ladder-day-${index}` });
    const stamp = reelMeritStamp(store, bout, { watched: false, speed: 1 });
    const filed = meritOf(store.fileResult(bout, "ladder-auto"));
    assert.equal(stamp, filed, `bout ${index}`);
    // A watched reel is never charged to the Timesheet, so it shows what a bout pays with the room left out.
    if (filed !== meritOf(store.forecastResult(receipt({ matchId: "probe-unlimited" }), "ladder-watched"))) paidLess += 1;
  }
  assert.ok(paidLess > 0, "the 1,350 Merit room fills within a hundred 15-Merit bouts");
});

test("another filing in the same room between the stamp and the close: the filing wins, and the report says so", () => {
  const store = storeOn();
  // Fill the Ladder room (auto-battle and auto-continue share it) until one more bout is all it has room for.
  const onePays = meritOf(store.forecastResult(receipt({ matchId: "probe-one" }), "auto-continue"));
  for (let index = 0; store.timesheet("ladder-auto").available > onePays; index += 1) store.fileResult(receipt({ matchId: `fill-${index}` }), "auto-continue");
  const bout = receipt({ matchId: "ladder-raced" });
  const promised = reelMeritStamp(store, bout, { watched: false, speed: 1 });
  assert.ok(promised > 0, "the reel promises what the room still holds");
  store.fileResult(receipt({ matchId: "second-tab" }), "auto-continue");
  const filed = meritOf(store.fileResult(bout, "ladder-auto"));
  assert.ok(filed === null || filed < promised, `the room was used first: promised ${promised}, filed ${filed}`);
  const line = reelStampChanged(promised, filed);
  assert.match(line, new RegExp(`^The reel showed \\+${promised} Merit; another filing landed while it was open, so this bout paid (none|\\+\\d+)\\.$`));
  assert.equal(reelStampChanged(promised, promised), "", "no line when the filing paid what the reel showed");
  assert.equal(reelStampChanged(null, 15), "", "no line when the reel showed no stamp");
});

test("the stamp is said to a screen reader as a forecast", () => {
  assert.equal(reelStampWords(12), "This bout pays 12 Merit when you close the reel.");
  assert.equal(reelStampWords(1350), "This bout pays 1,350 Merit when you close the reel.");
  assert.equal(reelStampWords(null), "", "the live region stays mounted and empty");
});
