// Scenes to read again (the Night Book's replays, folded into the Arc Ledger, app/story/story-scenes.ts): every scene a
// player has seen, by arc and chapter, from the outline alone; a won chapter's scenes are all seen.
import test from "node:test";
import assert from "node:assert/strict";
import { demoEnv, CLASSIC } from "../helpers/story-fixtures.mjs";
import { emptySaga } from "../../engine/story/saga.mjs";
import { sceneCount, sceneShelf } from "../../app/story/story-scenes.ts";
import { readSaga, runState, startRun, withActions } from "../../app/story/story-store.ts";
import { autoAction, simBout } from "../../engine/story/sim.mjs";
import { step } from "../../engine/story/chapter-run.mjs";

const ENV = demoEnv();
const PKG = ENV.pkg;

test("nothing seen, nothing on the shelf; a scene seen in a run is listed under its arc and chapter", () => {
  const saga = emptySaga(PKG);
  assert.deepEqual(sceneShelf(PKG, saga), []);
  saga.seen.scenes = [`${CLASSIC.chapters[1]}.mid`];
  const shelf = sceneShelf(PKG, saga);
  assert.equal(shelf.length, 1);
  assert.equal(shelf[0].arcId, CLASSIC.arcId);
  assert.deepEqual(shelf[0].chapters.map((chapter) => [chapter.chapterId, chapter.number, chapter.scenes.map((entry) => [entry.sceneId, entry.label])]), [[CLASSIC.chapters[1], 2, [[`${CLASSIC.chapters[1]}.mid`, "Midway"]]]]);
});

test("a won chapter replays every scene, in the order it plays: the stops, the face-off, the win", () => {
  const saga = emptySaga(PKG);
  saga.arcs["arc-005"] = { chapters: { "ch-005-1": { won: true } }, complete: false, keepsake: null, card: null, flags: [] };
  const [arc] = sceneShelf(PKG, saga);
  assert.deepEqual(arc.chapters[0].scenes.map((entry) => entry.label), ["Opening", "Midway", "Before the boss", "Face-off", "Won"]);
  assert.equal(sceneCount([arc]), 5);
  // Every listed scene is in the chapter's script.
  for (const entry of arc.chapters[0].scenes) assert.ok(PKG.chapters.get("ch-005-1").script.scenes[entry.sceneId], entry.sceneId);
});

test("a completed scene is readable before its chapter files and keeps retry rules separate", () => {
  let saga = startRun(ENV, emptySaga(PKG), "arc-parry", "parry-1", 5);
  let state = runState(ENV, saga.run);
  for (let turn = 0; turn < 100 && state.status === "active" && !state.seenScenes.length; turn++) {
    const action = state.queue[0]?.kind === "bout" ? simBout(ENV, state) : autoAction(ENV, state);
    state = step(ENV, state, action).state;
    saga = withActions(saga, [...saga.run.actions, action], state);
  }
  assert.ok(state.seenScenes.length);
  assert.equal(state.status, "active");
  assert.deepEqual(saga.seen.scenes, [], "the replay index does not change retry skips");
  const reloaded = readSaga({ getItem: () => JSON.stringify(saga) });
  assert.equal(sceneCount(sceneShelf(PKG, reloaded, state.seenScenes)), 1, "a saved scene is listed once");
  assert.equal(sceneCount(sceneShelf(PKG, reloaded)), 1, "it is indexed before the chapter files");
  assert.equal(sceneCount(sceneShelf(PKG, { ...reloaded, run: null })), 1, "the index survives leaving a chapter");
});
