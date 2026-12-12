// Seeded equivalence digests (cleanup wave 0h). Each tests/equivalence/*.test.mjs plays one bout runner over a fixed
// set of seeds and reduces every run to a small digest: winner, rounds, final HP, a hash of the decision log and the
// Merit receipt. The digests recorded in digests.json are what the code did when they were recorded; a refactor that
// must not change behaviour (one auto-play runtime, the engine/ladder move, folder renames) proves it by passing.
//
// Recording is deliberate: `DIGESTS_RECORD=1 npm run digests:record` (scripts/build/record-digests.mjs). Without
// DIGESTS_RECORD=1 a digest test only compares. See docs/testing.md.
import "./base-roster-pin.mjs"; // first: pins the roster before any app module copies it
import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import test from "node:test";
import { canonicalJson, stableHash } from "../fixtures/game.mjs";
import { economy } from "../../app/career/career.ts";
import { EngineSession } from "../../app/mat/engine-session.ts";

// Every digest plays without a career: no collection card pool, no career-only rules (as the runner tests do).
EngineSession.cardPoolSource = () => null;
EngineSession.careerSource = () => false;

export { canonicalJson, economy, stableHash };
export const DIGESTS_PATH = new URL("./digests.json", import.meta.url);
export const RECORDING = process.env.DIGESTS_RECORD === "1";

/** The fixed seeds every runner is digested over (a runner may take a prefix when its runs are long). */
export const SEEDS = Object.freeze([1, 2, 3, 5, 8, 13]);

/** A fixed clock for everything that stamps a time: digests must not depend on when they ran. */
export const DAY = "2026-12-11";
export const AT = `${DAY}T10:00:00.000Z`;

/** The table every app runner plays: the live Second Printing table, no Locations. */
export const TABLE_SETTINGS = Object.freeze({ tempo: true, locations: false, balancedMarket: true, houseRules: [] });

const readDigests = () => (existsSync(DIGESTS_PATH) ? JSON.parse(readFileSync(DIGESTS_PATH, "utf8")) : { runners: {} });

/** digests.json with keys sorted, one runner per block, so a re-record diffs by runner and case. */
function writeDigests(all) {
  const sorted = JSON.parse(canonicalJson(all));
  writeFileSync(DIGESTS_PATH, `${JSON.stringify(sorted, null, 2)}\n`);
}

/**
 * Register a runner's digest test. `cases` maps a case name (e.g. "seed-3" or "balanced/seed-2") to a function that
 * plays it and returns its digest (plain JSON, or a promise of it). Comparing: every recorded case must come out the same, and the set of
 * cases must match. Recording (DIGESTS_RECORD=1): the runner's block in digests.json is replaced.
 */
export function digestRunner(runner, description, cases) {
  test(`equivalence: ${runner} - ${description}`, async () => {
    const actual = {};
    for (const [name, play] of Object.entries(cases)) actual[name] = JSON.parse(canonicalJson(await play()));
    if (RECORDING) {
      const all = readDigests();
      all.runners[runner] = { description, cases: actual };
      writeDigests(all);
      return;
    }
    const recorded = readDigests().runners[runner];
    assert.ok(recorded, `no digests recorded for ${runner}: run DIGESTS_RECORD=1 npm run digests:record`);
    assert.deepEqual(Object.keys(actual).sort(), Object.keys(recorded.cases).sort(), `${runner}: the digested cases changed`);
    for (const [name, digest] of Object.entries(actual)) {
      assert.deepEqual(digest, recorded.cases[name], `${runner} ${name} no longer plays the same (behaviour changed; if intended, re-record)`);
    }
  });
}

/** What a finished EngineSession bout comes to. */
export function sessionDigest(session) {
  const game = session.game;
  return {
    winner: game.winner,
    reason: game.reason,
    rounds: game.round,
    finalHp: game.players.map((player) => player.hp),
    decisions: session.decisions.length,
    decisionHash: stableHash(session.decisions),
  };
}

/** What a Merit receipt and its payroll come to: the headline numbers, plus a hash of everything. */
export function receiptDigest(receipt, payroll = null) {
  return {
    receiptHash: stableHash(receipt),
    ...(payroll ? { merit: payroll.merit, tickets: payroll.tickets, stubs: payroll.stubs, eligible: payroll.eligible, payrollHash: stableHash(payroll) } : {}),
  };
}

/** A Storage stand-in (localStorage's surface) over a Map. */
export function memoryStorage(entries = {}) {
  const data = new Map(Object.entries(entries));
  return {
    get length() { return data.size; },
    key: (index) => [...data.keys()][index] ?? null,
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => { data.set(key, String(value)); },
    removeItem: (key) => { data.delete(key); },
    clear: () => data.clear(),
    data,
  };
}

/** A fresh, seeded career for a digest case (the real economy; no storage, no clock). */
export const freshCareer = (seed) => economy.newCareer({ profileId: `equivalence-${seed}`, createdAt: `${DAY}T08:00:00Z`, rngSeed: seed });

/** Pay a match receipt into a career at the fixed clock, as the career store does: { state, payroll }. */
export const payMatch = (state, receipt) => economy.applyMatchResult(state, { ...receipt, day: DAY, at: AT });
