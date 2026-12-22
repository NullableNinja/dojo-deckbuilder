// The Run Report's Merit headline (owner-path pass #3): a finished run's Merit is read back from the career's own
// receipts, by the match ids the run filed under. A bout's id is rebuilt from the run's seeded draw (boutSeedAt), so
// it must be exactly the id the bout was filed with, a Spare Uniform retry included.
import "../equivalence/base-roster-pin.mjs"; // first: pins the roster before any app module copies it
import test from "node:test";
import assert from "node:assert/strict";
import "../helpers/tsx-hooks.mjs";

const { setSaveBackend } = await import("../../app/platform/save-store.ts");
const memory = () => { const data = new Map(); return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)), removeItem: (key) => data.delete(key), key: (index) => [...data.keys()][index] ?? null, get length() { return data.size; } }; };
const local = memory();
setSaveBackend("local", () => local);

const { autoBattle } = await import("../../app/ladder/ladder-bout.ts");
const { newRun, recordBout, boutSetup, boutSeedAt } = await import("../../app/ladder/ladder-run.ts");
const { withEdition } = await import("../../app/play/editions.ts");
const { economy } = await import("../../app/career/career.ts");
const { runMatchIds, runMeritFiled } = await import("../../app/ladder/ladder-run-merit.ts");

const TABLE = withEdition({ tempo: true, locations: false, balancedMarket: true, houseRules: [] }, "second-printing");
const AT = "2026-12-01T08:00:00Z";
const DAY = "2026-12-01";

/** Plays the run's bout on Auto and files it in the run; the receipt the career would file for it. */
function fight(run) {
  const bout = autoBattle(run, { table: TABLE, style: "balanced", names: String });
  const next = recordBout(run, { stop: run.stop, won: bout.won, hpAfter: bout.hpAfter, opponentHpAfter: bout.opponentHpAfter, opponentId: bout.setup.opponentId, auto: true });
  return { next, receipt: bout.receipt };
}

test("boutSeedAt is the seed boutSetup deals, on every try", () => {
  for (let seed = 1; seed <= 12; seed += 1) {
    const run = newRun("DDB-CHR-CORE-001", seed, AT);
    assert.equal(boutSeedAt(run, run.stop, 0), boutSetup(run).seed);
    const retry = { ...run, bouts: [{ stop: run.stop, opponentId: "x", won: false, hpAfter: 3, auto: true, attempt: 0 }] };
    assert.equal(boutSeedAt(retry, retry.stop, 1), boutSetup(retry).seed, "a Spare Uniform retry draws its own seed");
  }
});

test("each filed bout's receipt is found by the run, a retry included, and the run's Merit is their sum", () => {
  let retries = 0;
  for (let seed = 1; seed <= 30; seed += 1) {
    let run = newRun("DDB-CHR-CORE-001", seed, AT);
    const receipts = [];
    for (let tries = 0; tries < 2 && run.status === "active"; tries += 1) {
      const { next, receipt } = fight(run);
      assert.notEqual(next, run, "the run filed the bout");
      if (receipt) receipts.push(receipt);
      const stillHere = next.status === "active" && next.stop === run.stop;
      run = next;
      if (!stillHere) break;
      retries += 1;
    }
    const ids = runMatchIds(run);
    for (const receipt of receipts) assert.ok(ids.has(receipt.matchId), `seed ${seed}: ${receipt.matchId} is this run's`);
    let state = economy.newCareer({ profileId: "run-merit", createdAt: AT, rngSeed: 1 });
    let paid = 0;
    for (const receipt of receipts) {
      const filed = economy.applyMatchResult(state, { ...receipt, day: DAY, at: AT });
      state = filed.state;
      paid += filed.payroll.merit;
    }
    const other = economy.applyMatchResult(state, { matchId: "quick-duel:1:a+b", mode: "quick-duel", table: "vs-bots", result: "win", rounds: 7, difficulty: "certified", promotions: 1, opponents: 1, day: DAY, at: AT });
    assert.equal(runMeritFiled(run, other.state.receipts), paid, `seed ${seed}: the run's bouts, and nothing else`);
  }
  assert.ok(retries > 0, "a Spare Uniform retry was covered");
  assert.equal(runMeritFiled(newRun("DDB-CHR-CORE-001", 1, AT), null), null, "a guest has no receipts: nothing to say");
});

test("the commendation counts too, under its own receipt id", () => {
  const run = newRun("DDB-CHR-CORE-001", 5, AT);
  assert.equal(runMeritFiled(run, [{ matchId: `field-run:${run.id}`, merit: 120 }, { matchId: "field-run:another", merit: 99 }]), 120);
});
