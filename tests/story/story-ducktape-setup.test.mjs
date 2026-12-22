// Act II's closing turn (EVT-37, Ducktape stands up in Clip's case) is set up on screen along the live key line, in
// the Bible's three steps of denial (BIBLE:238/302): the mug at "the Administrator", going quiet at "the Agreement,
// cl. 9", knowing the stamp, and the toolbox on his knees in the bridges before he opens it.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { demoEnv } from "../helpers/story-fixtures.mjs";

const PKG = demoEnv().pkg;
const script = (chapterId) => JSON.parse(readFileSync(new URL(`../../content/story/packages/act-one-invoices/chapters/${chapterId}/script.json`, import.meta.url), "utf8"));
const wonText = (chapterId) => script(chapterId).scenes[`${chapterId}.won`].beats.map((beat) => beat.text ?? "").join("\n");
const KEY_LINE = ["parry-1", "ch-006-1", "ch-033-1", "ch-005-1", "ch-040-1", "ch-007-1", "ch-036-1", "ch-026-1"];

test("every case that sets up Ducktape's statement is live and on the key line before Clip's", () => {
  for (const chapterId of KEY_LINE) {
    const arc = [...PKG.arcs.values()].find((entry) => entry.chapters.includes(chapterId));
    assert.equal(arc.status, "live", chapterId);
  }
});

test("Ducktape is introduced at his first beat and steps through his denial before he stands up", () => {
  const parry = wonText("parry-1");
  assert.match(parry, /Sensei Ducktape, who runs the Dojo/, "introduced on screen the first time he appears");
  assert.match(parry, /the Administrator deems instructional/);
  assert.match(parry, /mug down too carefully/, "step one: the mug, and nothing else");
  assert.match(wonText("ch-005-1"), /“the Agreement, cl\. 9”[^\n]*went quiet/, "step two: he goes quiet at the Agreement");
  assert.match(wonText("ch-007-1"), /three holes[^\n]*toolbox on his knees/, "step three: he knows the stamp; the toolbox in C-07's bridge");
  assert.match(wonText("ch-036-1"), /toolbox on his knees/, "the toolbox again in the Rebooter's bridge");
  const hearing = wonText("ch-026-1");
  assert.match(hearing, /toolbox on his knees\. He stands up\./);
  assert.match(hearing, /I signed a roof agreement\. Ten years ago\. I didn't read it\./);
});
