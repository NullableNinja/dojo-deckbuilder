// A grudge match fought on the mat (Ladder rules audit #10): it files into its run like a floor bout, and its result
// screen has the Ladder's verdict. A loss there moves the run on without spending a Spare Uniform (off the clock), so it
// files as "limped", never as "spare". In the run's commendation every bout counts by how it was played, a grudge
// match included: by hand, it is fought; on Auto, it is auto.
import "../equivalence/base-roster-pin.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import "../helpers/tsx-hooks.mjs";
import { boutSetup, newRun, stopsFor } from "../../app/ladder/ladder-run.ts";
import { FIELD_TEST_KEY } from "../../app/ladder/ladder-status.ts";
import { resetSaveBackends, saveStorage, setSaveBackend } from "../../app/platform/save-store.ts";

const { fileLadderBout } = await import("../../app/result/match-kind-filers.ts");
const { commendationFiling } = await import("../../app/ladder/ladder-commendation.ts");

const FIGHTER = "DDB-CHR-CORE-001";
const AT = "2026-12-14T08:00:00Z";

/** A seeded run standing on a grudge match, its lane taken. */
function atGrudge() {
  for (let seed = 1; seed < 300; seed += 1) {
    const run = newRun(FIGHTER, seed, AT);
    const index = stopsFor(run).findIndex((stop) => stop.kind === "rival");
    if (index < 0) continue;
    const stop = stopsFor(run)[index];
    return { ...run, stop: index, lanes: { [stop.half]: stop.lane } };
  }
  throw new Error("no grudge match");
}

function withSavedRun(run, body) {
  const store = new Map();
  setSaveBackend("local", () => ({ getItem: (key) => store.get(key) ?? null, setItem: (key, value) => store.set(key, String(value)), removeItem: (key) => store.delete(key), key: (index) => [...store.keys()][index] ?? null, get length() { return store.size; } }));
  try { saveStorage.setItem(FIELD_TEST_KEY, JSON.stringify({ run, best: { floors: 0, wins: 0, runsWon: 0, byFighter: {} } })); return body(); } finally { resetSaveBackends(); }
}

test("a grudge match lost on the mat files as limped: the run moves on, no Spare Uniform spent", () => {
  const grudge = atGrudge();
  const { event, opponentId } = boutSetup(grudge);
  assert.equal(event.kind, "ladder-grudge");
  withSavedRun(grudge, () => {
    assert.equal(fileLadderBout({ id: event.id, won: false, hpAfter: 0, opponentHpAfter: 5, opponentId, fighterId: FIGHTER, stagesCleared: 0 }), "limped");
    const saved = JSON.parse(saveStorage.getItem(FIELD_TEST_KEY)).run;
    assert.equal(saved.stop > grudge.stop, true);
    assert.equal(saved.spares, grudge.spares);
  });
  // A floor bout lost with a Spare Uniform left still files as spare.
  const bout = { ...newRun(FIGHTER, 5, AT), stop: 0 };
  const setup = boutSetup(bout);
  withSavedRun(bout, () => assert.equal(fileLadderBout({ id: setup.event.id, won: false, hpAfter: 0, opponentHpAfter: 5, opponentId: setup.opponentId, fighterId: FIGHTER, stagesCleared: 0 }), "spare"));
});

test("the grudge match's result screen has the Ladder verdict, with the off-the-clock words for a loss", () => {
  const verdicts = readFileSync(new URL("../../app/result/match-verdicts.tsx", import.meta.url), "utf8");
  assert.match(verdicts, /"field-test": ladderVerdict,/);
  assert.match(verdicts, /"ladder-grudge": ladderVerdict,/);
  const verdict = readFileSync(new URL("../../app/ladder/ladder-verdict.tsx", import.meta.url), "utf8");
  assert.match(verdict, /filed === "limped" \? "Grudge match lost, but it was off the clock: nothing lost\. It pays no Merit and spends no Spare Uniform\. You limp on to the next stop\."/);
});

test("the commendation counts a grudge match by how it was played: by hand as fought, on Auto as auto", () => {
  const base = { ...newRun(FIGHTER, 5, AT), status: "lost" };
  const bouts = [
    { stop: 0, won: true, auto: false },                  // a floor bout by hand
    { stop: 9, won: false, auto: false },                 // a grudge match fought on the mat
    { stop: 10, won: true, auto: true },                  // a grudge match on Auto, unwatched
    { stop: 11, won: true, auto: true, watched: true },   // a floor bout on Auto, watched
  ];
  const filing = commendationFiling({ ...base, bouts }, { floors: 0, wins: 0, runsWon: 0, byFighter: {} });
  assert.equal(filing.foughtShare, 2 / 4, "both hand bouts, the grudge match among them");
  assert.equal(filing.watchedShare, 1 / 4);
  assert.equal(filing.passed, false);
  assert.equal(filing.timesheetSource, "ladder-auto");
  const source = readFileSync(new URL("../../app/ladder/ladder-run-view.tsx", import.meta.url), "utf8");
  assert.match(source, /careerStore\.recordFieldTestRun\(commendationFiling\(run, best\)\)/);
});
