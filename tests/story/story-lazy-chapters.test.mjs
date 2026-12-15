// Story Mode loads a chapter's script, board and events when a run needs them (app/story/story-package.ts), so the board's
// download does not grow with the number of chapters. The engine marks a chapter playable from its chapter.json alone.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { demoRaw } from "../helpers/story-fixtures.mjs";
import { indexPackage } from "../../engine/story/package.mjs";
import { nightRota } from "../../engine/story/night-shift.mjs";
import { emptySaga, sagaSpine } from "../../engine/story/saga.mjs";

test("a chapter is playable from its outline: its board may load later, and the spine and rota agree", () => {
  const raw = demoRaw();
  const full = indexPackage(raw);
  const outline = indexPackage({ ...raw, chapters: raw.chapters.map((entry) => ({ chapter: entry.chapter, script: null, board: null, boardLater: Boolean(entry.board), events: [] })) });
  for (const [id, chapter] of full.chapters) {
    assert.equal(outline.chapters.get(id).playable, chapter.playable, id);
    assert.equal(outline.chapters.get(id).board, null);
  }
  assert.deepEqual(nightRota(outline), nightRota(full));
  assert.deepEqual(sagaSpine(outline, emptySaga(outline)), sagaSpine(full, emptySaga(full)));
});

test("the Story chunk carries only the outline; scripts, boards, chapter events and act pools load on demand", () => {
  const source = readFileSync("app/story/story-package.ts", "utf8");
  const outline = source.match(/const OUTLINE = import\.meta\.glob[^;]+;/s)[0];
  assert.doesNotMatch(outline, /script|board|events\.json|act-/);
  assert.match(outline, /eager: true/);
  const later = source.match(/const LATER = import\.meta\.glob[^;]+;/s)[0];
  assert.match(later, /\{script,board,events\}\.json/);
  assert.match(later, /act-\*\.json/);
  assert.doesNotMatch(later, /eager/);
  // Every way into a run loads its chapter first.
  const home = readFileSync("app/story/story-home.tsx", "utf8");
  for (const start of ["playChapter(ready", "startHandoff(ready"]) assert.ok(home.includes(start), start);
  // The Night Shift starts from Today now (lane 26): its chapter is loaded before the night is dealt.
  const night = readFileSync("app/today/today-night-shift.tsx", "utf8");
  assert.match(night, /const env = await loadChapters\(\[[^\n]+\n\s+const started = commitSaga\(\(stored\) => startNight\(env, /);
});
