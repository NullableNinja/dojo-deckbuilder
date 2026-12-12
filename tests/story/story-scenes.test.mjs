// Scenes to read again (the Night Book's replays, folded into the Arc Ledger, app/story/story-scenes.ts): every scene a
// player has seen, by arc and chapter, from the outline alone; a won chapter's scenes are all seen.
import test from "node:test";
import assert from "node:assert/strict";
import { demoEnv } from "../helpers/story-fixtures.mjs";
import { emptySaga } from "../../engine/story/saga.mjs";
import { sceneCount, sceneShelf } from "../../app/story/story-scenes.ts";

const PKG = demoEnv().pkg;

test("nothing seen, nothing on the shelf; a scene seen in a run is listed under its arc and chapter", () => {
  const saga = emptySaga(PKG);
  assert.deepEqual(sceneShelf(PKG, saga), []);
  saga.seen.scenes = ["parry-2.mid"];
  const shelf = sceneShelf(PKG, saga);
  assert.equal(shelf.length, 1);
  assert.equal(shelf[0].arcId, "arc-parry");
  assert.deepEqual(shelf[0].chapters.map((chapter) => [chapter.chapterId, chapter.number, chapter.scenes.map((entry) => [entry.sceneId, entry.label])]), [["parry-2", 2, [["parry-2.mid", "Midway"]]]]);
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
