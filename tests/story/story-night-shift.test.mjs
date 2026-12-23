// The Night Shift (framework §6.5, SM2-157, SM2-201): one board a day, the same for everyone; an archive that never
// expires and a count that never resets; played beside the arc run (parked, never overwritten) and filed only into its
// own archive (no Gold Stars, no World Changes, no arc progress).
import test from "node:test";
import assert from "node:assert/strict";
import { demoEnv, CLASSIC } from "../helpers/story-fixtures.mjs";
import { emptySaga, parseSaga } from "../../engine/story/saga.mjs";
import { fileNight, nightRota, nightShiftFor, nightsOf } from "../../engine/story/night-shift.mjs";
import { finishRun, playChapter, readSaga, reconcileSaga, runState, sagaProgress, startNight, startRun, unfinishedNights, withActions, withBoutOut } from "../../app/story/story-store.ts";
import { autoAction, simBout } from "../../engine/story/sim.mjs";
import { step } from "../../engine/story/chapter-run.mjs";

const ENV = demoEnv();

test("a day deals one chapter and seed, the same every time and whatever the save, from the playable rota", () => {
  const night = nightShiftFor(ENV.pkg, "2026-12-12");
  assert.deepEqual(nightShiftFor(ENV.pkg, "2026-12-12"), night);
  assert.ok(nightRota(ENV.pkg).some((entry) => entry.chapterId === night.chapterId));
  const chapters = new Set(Array.from({ length: 30 }, (_, day) => nightShiftFor(ENV.pkg, `2027-01-${String(day + 1).padStart(2, "0")}`).chapterId));
  assert.ok(chapters.size >= 4, "the nights go round the rota");
  assert.throws(() => nightShiftFor(ENV.pkg, "tomorrow"));
  const a = startNight(ENV, emptySaga(ENV.pkg), "2026-12-12");
  const b = startNight(ENV, startRun(ENV, emptySaga(ENV.pkg), "arc-bento", "bento-1", 5), "2026-12-12");
  assert.deepEqual([a.run.chapterId, a.run.seed, a.run.carry], [b.run.chapterId, b.run.seed, b.run.carry], "nothing from the save goes in");
});

test("filing a night counts it once and keeps its first result; the record survives a save round trip", () => {
  let saga = emptySaga(ENV.pkg);
  saga = fileNight(saga, { day: "2026-12-11", chapterId: "parry-1", won: true, rolls: 15, level: 6 });
  saga = fileNight(saga, { day: "2026-12-11", chapterId: "parry-1", won: false, rolls: 30, level: 2 });
  saga = fileNight(saga, { day: "2026-12-09", chapterId: CLASSIC.chapters[1], won: false, rolls: 19, level: 4 });
  const nights = nightsOf(parseSaga(JSON.stringify(saga)));
  assert.equal(nights.worked, 2);
  assert.deepEqual(nights.archive.map((entry) => [entry.day, entry.won]), [["2026-12-09", false], ["2026-12-11", true]]);
});

test("a night parks the arc run, files only into the archive, and gives the arc run back as it was", () => {
  let saga = startRun(ENV, emptySaga(ENV.pkg), "arc-parry", "parry-1", 21);
  saga = { ...saga, run: { ...saga.run, actions: [{ type: "sceneDone", picks: [] }] } };
  const arcRun = saga.run;
  saga = startNight(ENV, saga, "2026-12-13");
  assert.equal(saga.run.night, "2026-12-13");
  assert.deepEqual(saga.parkedRun, arcRun);
  assert.equal(sagaProgress(saga).current, "parry-1", "the picker still shows the arc run as current");
  let state = runState(ENV, saga.run);
  while (state.status === "active") state = step(ENV, state, state.queue[0]?.kind === "bout" ? simBout(ENV, state) : autoAction(ENV, state)).state;
  const done = finishRun(ENV, saga, state);
  assert.deepEqual(done.grants, []);
  assert.deepEqual(done.worldChanges, []);
  assert.deepEqual(done.saga.run, arcRun, "the arc run is back");
  assert.equal(done.saga.parkedRun, null);
  assert.deepEqual(done.saga.arcs, saga.arcs, "no arc progress");
  assert.equal(nightsOf(done.saga).worked, 1);
  // Starting the parked chapter from the picker brings the parked run back instead of a new one.
  const again = startRun(ENV, startNight(ENV, done.saga, "2026-12-14"), "arc-parry", "parry-1", 99);
  assert.deepEqual(again.run, arcRun);
});

test("a chapter renamed by a package update moves the arc run parked behind a Night Shift too, so it is not lost", () => {
  const renamed = { ...ENV, pkg: { ...ENV.pkg, meta: { ...ENV.pkg.meta, renamed: { "bento-one-old": "bento-1" } } } };
  const parked = { arcId: "arc-bento", chapterId: "bento-one-old", seed: 5, actions: [], carry: {}, snapshot: null, bout: null };
  const night = startNight(ENV, emptySaga(ENV.pkg), "2026-12-12").run;
  const saga = { ...emptySaga(ENV.pkg), run: night, parkedRun: parked, arcRun: { "arc-bento": { drawn: [] } } };
  const reconciled = reconcileSaga(renamed, saga);
  assert.equal(reconciled.parkedRun.chapterId, "bento-1");
  assert.ok(runState(renamed, reconciled.parkedRun), "the parked run replays on its new id");
  assert.equal(sagaProgress(reconciled).current, "bento-1", "the picker offers Continue on the renamed chapter");
  assert.equal(startRun(renamed, reconciled, "arc-bento", "bento-1", 99).run.seed, 5, "pressing Play there resumes it");
});

/** The run with one more action taken (the simulator's choice), so a resumed run can be told from a fresh one. */
function oneStepOn(run) {
  const state = runState(ENV, run);
  return { ...run, actions: [...run.actions, state.queue[0]?.kind === "bout" ? simBout(ENV, state) : autoAction(ENV, state)] };
}

test("Continue on the parked arc chapter during a Night Shift resumes the arc run, even when tonight deals the same chapter", () => {
  let saga = startRun(ENV, emptySaga(ENV.pkg), "arc-parry", "parry-1", 21);
  const arcRun = saga.run;
  // A night that deals the arc run's own chapter, found from the rota (the package's size decides which day that is).
  const day = Array.from({ length: 2000 }, (_, n) => new Date(Date.UTC(2026, 11, 12 + n)).toISOString().slice(0, 10)).find((date) => nightShiftFor(ENV.pkg, date)?.chapterId === "parry-1");
  assert.ok(day, "some night deals parry-1");
  saga = startNight(ENV, saga, day);
  assert.equal(saga.run.chapterId, "parry-1", "tonight deals the arc run's own chapter");
  const resumed = playChapter(ENV, saga, "arc-parry", "parry-1", 99);
  assert.deepEqual(resumed.run, arcRun, "the board plays the arc run, not the night");
  assert.equal(playChapter(ENV, resumed, "arc-parry", "parry-1", 100), resumed, "continuing the run in play changes nothing");
});

test("leaving a Night Shift for the arc keeps the night parked: working it again carries on where it stood", () => {
  let saga = startRun(ENV, emptySaga(ENV.pkg), "arc-parry", "parry-1", 21);
  saga = startNight(ENV, saga, "2026-12-13");
  saga = { ...saga, run: oneStepOn(saga.run) };
  const night = saga.run;
  const arc = playChapter(ENV, saga, "arc-parry", "parry-1", 99);
  assert.equal(arc.run.night, undefined, "the arc run is in play");
  assert.equal(sagaProgress(arc).current, "parry-1");
  const back = startNight(ENV, arc, "2026-12-13");
  assert.deepEqual(back.run, night, "the night comes back with its progress");
  assert.equal(back.parkedRun.chapterId, "parry-1", "and the arc run is parked again");
  const other = playChapter(ENV, saga, "arc-bento", "bento-1", 7);
  assert.deepEqual(startNight(ENV, other, "2026-12-13").run, night, "a new arc run does not drop the night either");
});

test("playing a past shift preserves a different unfinished night and the chapter across a reload", () => {
  const sunday = "2026-12-13";
  const saturday = "2026-12-12";
  const arc = startRun(ENV, emptySaga(ENV.pkg), "arc-parry", "parry-1", 21).run;
  const active = startNight(ENV, { ...emptySaga(ENV.pkg), run: arc }, sunday);
  const sundayRun = oneStepOn(active.run);
  const working = { ...active, run: sundayRun };
  const resumedArc = playChapter(ENV, working, "arc-parry", "parry-1", 99);
  for (const before of [working, resumedArc]) {
    const switched = startNight(ENV, before, saturday);
    const saturdayRun = oneStepOn(switched.run);
    const saved = { ...switched, run: saturdayRun };
    const reloaded = readSaga({ getItem: () => JSON.stringify(saved) });
    assert.deepEqual(unfinishedNights(reloaded)[sunday], sundayRun);
    const back = startNight(ENV, reloaded, sunday);
    assert.deepEqual(back.run, sundayRun);
    assert.deepEqual(back.parkedRun, arc);
    assert.deepEqual(startNight(ENV, back, saturday).run, saturdayRun);
  }
});

test("a manually played bout stays addressable when its night is parked and reloaded", () => {
  const day = "2026-12-13";
  let saga = startRun(ENV, emptySaga(ENV.pkg), "arc-parry", "parry-1", 21);
  saga = startNight(ENV, saga, day);
  let state = runState(ENV, saga.run);
  for (let turn = 0; turn < 100 && state.status === "active" && state.queue[0]?.kind !== "bout"; turn++) {
    const action = autoAction(ENV, state);
    state = step(ENV, state, action).state;
    saga = withActions(saga, [...saga.run.actions, action], state);
  }
  assert.equal(state.queue[0]?.kind, "bout");
  saga = withBoutOut(saga, "hand");
  const bout = saga.run.bout;
  const chapter = playChapter(ENV, saga, "arc-parry", "parry-1", 99);
  const parked = startNight(ENV, chapter, "2026-12-12");
  for (const save of [chapter, parked]) {
    const reloaded = readSaga({ getItem: () => JSON.stringify(save) });
    assert.deepEqual(startNight(ENV, reloaded, day).run.bout, bout);
  }
});
