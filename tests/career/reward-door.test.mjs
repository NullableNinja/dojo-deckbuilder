// The one reward door (docs/cleanup/lanes/lane-08.md): careerStore.fileResult owns the "is this a career?" gate, the
// Timesheet/Paid Time Off split and the Merit split, and every payroll's Merit is what the career is credited.
import assert from "node:assert/strict";
import test from "node:test";
import { createCareerStore, economy, filedInCareer } from "../../app/career/career.ts";

function memoryStorage() {
  const map = new Map();
  return { getItem: (key) => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key) };
}
const storeOn = () => createCareerStore({ storage: () => memoryStorage(), now: () => new Date("2026-12-11T12:00:00Z"), random: () => 0.42 });
const receipt = (overrides = {}) => ({ matchId: "door-1", mode: "quick-duel", table: "vs-bots", result: "win", rounds: 6, difficulty: "certified", promotions: 1, opponents: 1, ...overrides });

/** Receipt fixtures across tables, modes, results, Auto control and story chapters. */
const FIXTURES = [
  receipt(),
  receipt({ matchId: "door-loss", result: "loss", difficulty: "master" }),
  receipt({ matchId: "door-auto-battle", table: "auto-battle" }),
  receipt({ matchId: "door-handed", control: { turns: 10, autoTurns: 6, unwatchedTurns: 4 } }),
  receipt({ matchId: "door-watched-fast", control: { turns: 8, autoTurns: 8, watchedSpeeds: { 4: 8 } } }),
  receipt({ matchId: "door-boss", mode: "boss-blitz", bossStage: "final", opponents: 2 }),
  receipt({ matchId: "door-open-dojo", table: "open-dojo" }),
  receipt({ matchId: "door-short", rounds: 1 }),
];

test("fileResult by hand pays exactly what the old recordMatch paid", () => {
  for (const fixture of FIXTURES) {
    assert.deepEqual(storeOn().fileResult(fixture), storeOn().recordMatch(fixture), fixture.matchId);
  }
});

test("fileResult charges a match played without its player to its Timesheet source, and files it unpaid on request", () => {
  const charged = storeOn().fileResult(receipt(), "auto-continue");
  assert.deepEqual(charged, storeOn().recordMatch({ ...receipt(), timesheet: { source: "auto-continue" } }));
  assert.equal(charged.lines.find((line) => line.id === "timesheet")?.source, "auto-continue");
  assert.equal(charged.lines.some((line) => line.id === "paid-time-off"), false, "Paid Time Off is for hand play only");
  const unpaid = storeOn().fileResult(receipt(), "auto-continue", { unpaid: true });
  assert.equal(unpaid.merit, 0);
  assert.equal(unpaid.lines.find((line) => line.id === "timesheet")?.unpaid, true);
});

test("fileResult owns the career gate: no career, or off the clock, files nothing", () => {
  const blocked = createCareerStore({ storage: () => { throw new Error("SecurityError"); } });
  const none = blocked.fileResult(receipt());
  assert.equal(none.eligible, false);
  assert.equal(filedInCareer(none), false);
  const grudge = storeOn().fileResult(receipt({ event: "ladder-grudge" }));
  assert.equal(filedInCareer(grudge), true, "off the clock is still a career, it just pays nothing");
  assert.equal(filedInCareer(storeOn().fileResult(receipt())), true);
});

test("every payroll's Merit is what the career is credited (one credit, counted plus Merit only)", () => {
  const store = storeOn();
  for (const fixture of FIXTURES) {
    const before = economy.lifetimeMerit(store.get().state);
    const payroll = store.fileResult(fixture);
    const credited = economy.lifetimeMerit(store.get().state) - before;
    assert.equal(credited, payroll.merit + payroll.meritFromTickets, fixture.matchId);
    if (payroll.eligible) assert.equal(payroll.counted + payroll.meritOnly, payroll.merit, `${fixture.matchId}: the Merit split adds up`);
  }
});
