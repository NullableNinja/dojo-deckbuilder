// One answer to "what's next" on every end screen (the UX desk's block on the Act III side-case batch): the receipt's
// "Next on the docket", the arc complete screen's "Next lead" and the case the map opens on all name the same case.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { demoEnv } from "../helpers/story-fixtures.mjs";
import { arcHandoff, emptySaga, nextOnDocket, parseSaga, recordChapterResult } from "../../engine/story/saga.mjs";
import { docketFor } from "../../app/story/story-docket-words.ts";

const PKG = demoEnv().pkg;
const win = (saga, arcId) => recordChapterResult(PKG, saga, { arcId, chapterId: PKG.arcs.get(arcId).chapters[0], won: true }).saga;
const KEY_LINE = ["arc-parry", "arc-bento", "arc-006", "arc-033", "arc-005", "arc-040", "arc-007", "arc-036", "arc-026", "arc-002", "arc-028", "arc-039", "arc-025"];
const RINGS = { II: ["arc-031", "arc-037", "arc-012", "arc-019", "arc-018"], III: ["arc-009", "arc-041", "arc-013", "arc-024"] };

test("after every side case, the Next lead, the docket (the receipt and Home) and the map name the same case", () => {
  const filed = KEY_LINE.reduce(win, emptySaga(PKG));
  for (const [act, ring] of Object.entries(RINGS)) {
    for (const first of ring) {
      let saga = filed;
      let arcId = first;
      const played = [];
      while (arcId && ring.includes(arcId) && !played.includes(arcId)) {
        saga = win(saga, arcId);
        played.push(arcId);
        const lead = arcHandoff(PKG, saga, arcId);
        const docket = nextOnDocket(PKG, saga);
        if (lead) {
          assert.equal(docket.arcId, lead.arcId, `Act ${act}, after ${arcId} (first ${first}): the docket and the Next lead agree`);
          assert.match(docketFor(PKG, JSON.stringify(saga)).line, new RegExp(PKG.chapters.get(lead.chapterId).title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")), "the receipt's words name it");
        }
        arcId = docket.arcId;
      }
      assert.deepEqual([...played].sort(), [...ring].sort(), `Act ${act}: starting at ${first}, following what's next files every side case`);
    }
  }
});

test("the map opens on the same case: the run's, or what's next", () => {
  assert.match(readFileSync("app/story/story-home.tsx", "utf8"), /initialArc=\{\(saga\.run\?\.night \? saga\.parkedRun : saga\.run\)\?\.arcId \?\? nextOnDocket\(env\.pkg, saga\)\.arcId \?\? undefined\}/);
});

test("what's next is remembered across a reload", () => {
  const saga = win(KEY_LINE.reduce(win, emptySaga(PKG)), "arc-013");
  assert.equal(saga.lastComplete, "arc-013");
  assert.equal(nextOnDocket(PKG, parseSaga(JSON.stringify(saga))).arcId, arcHandoff(PKG, saga, "arc-013").arcId);
});
