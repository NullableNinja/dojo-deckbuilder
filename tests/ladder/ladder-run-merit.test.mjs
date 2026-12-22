// The Run Report's Merit headline (owner-path pass #3; lead, Dec 22): "+N Merit filed this run" is everything the run
// filed: its bouts, its commendation and its route and objective awards. Every Ladder receipt carries the run's id,
// so the figure is the career's whole Merit for that run, and another run's filings never count.
import "../equivalence/base-roster-pin.mjs"; // first: pins the roster before any app module copies it
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import "../helpers/tsx-hooks.mjs";

const { setSaveBackend } = await import("../../app/platform/save-store.ts");
const memory = () => { const data = new Map(); return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)), removeItem: (key) => data.delete(key), key: (index) => [...data.keys()][index] ?? null, get length() { return data.size; } }; };
const local = memory();
setSaveBackend("local", () => local);

const { autoBattle } = await import("../../app/ladder/ladder-bout.ts");
const { newRun, recordBout } = await import("../../app/ladder/ladder-run.ts");
const { withEdition } = await import("../../app/play/editions.ts");
const { createCareerStore } = await import("../../app/career/career.ts");
const { runMeritFiled } = await import("../../app/ladder/ladder-run-merit.ts");

const TABLE = withEdition({ tempo: true, locations: false, balancedMarket: true, houseRules: [] }, "second-printing");
const AT = "2026-12-01T08:00:00Z";
/** All the Merit the career holds: what counts toward the level (merit) and what was paid but not counted (meritOnly). */
const meritPaid = (state) => state.merit + (state.meritOnly ?? 0);
const freshStore = () => { const data = new Map(); const storage = { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: (key) => data.delete(key) }; return createCareerStore({ storage: () => storage, now: () => new Date(2026, 11, 1, 12), random: () => 0.42 }); };

/** Files a run the way the Ladder does: its bouts (a Spare Uniform retry when one is lost), its commendation, an award. */
function fileRun(store, seed) {
  let run = newRun("DDB-CHR-CORE-001", seed, AT);
  for (let tries = 0; tries < 2 && run.status === "active"; tries += 1) {
    const bout = autoBattle(run, { table: TABLE, style: "balanced", names: String });
    const next = recordBout(run, { stop: run.stop, won: bout.won, hpAfter: bout.hpAfter, opponentHpAfter: bout.opponentHpAfter, opponentId: bout.setup.opponentId, auto: true });
    if (bout.receipt) store.fileResult(bout.receipt, "ladder-auto");
    const retry = next.status === "active" && next.stop === run.stop;
    run = next;
    if (!retry) break;
  }
  // The commendation as the run end files it, for three floors, so that it pays.
  const commendation = store.recordFieldTestRun({ runId: run.id, floorsCleared: 3, passed: false });
  assert.ok(commendation.merit > 0, "the commendation pays");
  store.fileIdeaPay("directed-ladder-floor", `award:${run.id}`, { units: 25 }, { runId: run.id });
  return run;
}

test("the figure is the career's whole Merit for the run: bouts, commendation and awards, and nothing else", () => {
  for (let seed = 1; seed <= 30; seed += 1) {
    const store = freshStore();
    const before = meritPaid(store.get().state);
    const run = fileRun(store, seed);
    const after = store.get().state;
    assert.ok(meritPaid(after) > before, `seed ${seed}: the run paid something`);
    assert.equal(runMeritFiled(run, after.receipts), meritPaid(after) - before, `seed ${seed}: the career's full delta for the run`);
    const other = fileRun(store, seed + 100);
    store.fileResult({ matchId: `quick-duel:${seed}:a+b`, mode: "quick-duel", table: "vs-bots", result: "win", rounds: 7, difficulty: "certified", promotions: 1, opponents: 1 });
    const later = store.get().state;
    assert.equal(runMeritFiled(run, later.receipts), meritPaid(after) - before, `seed ${seed}: another run and another match never count`);
    assert.ok(runMeritFiled(other, later.receipts) > 0);
  }
  assert.equal(runMeritFiled(newRun("DDB-CHR-CORE-001", 1, AT), null), null, "a guest has no receipts: nothing to say");
});

test("every Ladder receipt carries the run: the bout's event, the commendation and the objective pay", () => {
  const run = newRun("DDB-CHR-CORE-001", 4, AT);
  const bout = autoBattle(run, { table: TABLE, style: "balanced", names: String });
  assert.equal(bout.setup.event.runId, run.id, "the bout's setup names its run");
  assert.equal(bout.receipt.runId, run.id, "and its receipt keeps it");
  const store = freshStore();
  store.recordFieldTestRun({ runId: run.id, floorsCleared: 2, passed: false });
  store.fileIdeaPay("directed-ladder-floor", "award:x", { units: 25 }, { runId: run.id });
  assert.deepEqual(store.get().state.receipts.map((receipt) => receipt.runId), [run.id, run.id], "the commendation's and the award's receipts too");
  const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
  assert.match(read("app/career/career-match.ts"), /\.\.\.\(setup\.event\?\.runId \? \{ runId: setup\.event\.runId \} : \{\}\),/, "a bout fought by hand on the mat too");
  assert.match(read("app/ladder/ladder-objective-pay.ts"), /store\.fileIdeaPay\(`directed-ladder-\$\{award\.kind\}`, award\.id, \{ units: award\.merit \}, \{ runId: run\.id \}\)/);
});
