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
const DUCKTAPE = "DDB-CHR-CORE-030";
const SET_UP = ["parry-1", "ch-005-1", "ch-007-1", "ch-036-1", "ch-026-1"];

/** The live key line in play order, read from the data: each arc's gate names the arc before it (an allOf gate's
 * last entry is the case that completes it). */
function keyLineBefore(arcId) {
  const line = [];
  for (let arc = PKG.arcs.get(arcId); arc; ) {
    line.unshift(arc);
    const gate = arc.opensAfter;
    const previous = gate?.arcComplete ?? gate?.allOf?.at(-1)?.arcComplete;
    arc = previous ? PKG.arcs.get(previous) : null;
  }
  return line;
}

test("the set-up cases come in play order on the live key line that leads to Clip's case", () => {
  const line = keyLineBefore("arc-026");
  assert.ok(line.every((arc) => arc.status === "live"), line.map((arc) => `${arc.id}:${arc.status}`).join(" "));
  const order = line.map((arc) => arc.chapters[0]);
  const positions = SET_UP.map((chapterId) => order.indexOf(chapterId));
  assert.ok(positions.every((position) => position >= 0), `every set-up case is on the line: ${order.join(" > ")}`);
  assert.deepEqual([...positions].sort((a, b) => a - b), positions, `in play order: ${order.join(" > ")}`);
});

test("Ducktape is on stage, with a face, on every set-up beat", () => {
  for (const chapterId of SET_UP.slice(0, -1)) {
    const scene = script(chapterId).scenes[`${chapterId}.won`];
    assert.ok(scene.cast.some((member) => member.id === DUCKTAPE), `${chapterId}: he is in the cast`);
    const beats = scene.beats.filter((beat) => beat.id.startsWith("dt"));
    assert.ok(beats.length > 0 && beats.every((beat) => beat.onstage?.includes(DUCKTAPE)), `${chapterId}: on stage on his beats`);
    const after = scene.beats[scene.beats.indexOf(beats.at(-1)) + 1];
    if (after) assert.ok(!after.onstage?.includes(DUCKTAPE), `${chapterId}: off stage again after them`);
  }
});

test("Ducktape is introduced at his first beat and steps through his denial before he stands up", () => {
  const parry = wonText("parry-1");
  assert.match(parry, /Sensei Ducktape, who runs the Dojo/, "introduced on screen the first time he appears");
  assert.match(parry, /read the next bill\'s last line aloud/, "the line is read aloud while he listens");
  assert.match(parry, /the Administrator deems instructional/);
  assert.match(parry, /mug down too carefully/, "step one: the mug, and nothing else");
  assert.match(wonText("ch-005-1"), /“the Agreement, cl\. 9”[^\n]*went quiet/, "step two: he goes quiet at the Agreement");
  assert.match(wonText("ch-007-1"), /three holes[^\n]*toolbox on his knees/, "step three: he knows the stamp; the toolbox in C-07's bridge");
  assert.match(wonText("ch-036-1"), /toolbox on his knees/, "the toolbox again in the Rebooter's bridge");
  const hearing = wonText("ch-026-1");
  assert.match(hearing, /Sensei Ducktape, his toolbox on his knees\. He stands up\./, "no second introduction");
  assert.match(hearing, /I signed a roof agreement\. Ten years ago\. I didn't read it\./);
});
