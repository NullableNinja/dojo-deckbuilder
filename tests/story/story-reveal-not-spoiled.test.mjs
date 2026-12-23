// A case's reveal is found at the fight: no event that can be dealt on a first run may already say it. The reveal is
// the won scene from its reveal beat on; an event "says it" when it shares a run of four words carrying at least two
// content words (five letters or more, not a number), so common phrasing and counts don't trip it.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";

const ROOT = new URL("../../content/story/packages/act-one-invoices/", import.meta.url);
const read = (path) => JSON.parse(readFileSync(new URL(path, ROOT), "utf8"));
const RUN = 4;
const NUMBERS = new Set(["hundred", "thousand", "three", "seven", "eight", "fifty", "forty", "sixty", "seventy", "eighty", "ninety", "twenty", "thirty", "eleven", "twelve"]);
const words = (text) => text.toLowerCase().replace(/[“”"'’.,!?;:()—-]/g, " ").split(/\s+/).filter(Boolean);
const meaningful = (run) => run.filter((word) => word.length >= 5 && !NUMBERS.has(word)).length >= 2;

function runsOf(text) {
  const list = words(text);
  const runs = [];
  for (let at = 0; at + RUN <= list.length; at += 1) {
    const run = list.slice(at, at + RUN);
    if (meaningful(run)) runs.push(run.join(" "));
  }
  return runs;
}

function revealOf(chapterId) {
  const won = Object.entries(read(`chapters/${chapterId}/script.json`).scenes).find(([id]) => id.endsWith(".won"))?.[1].beats ?? [];
  const from = won.findIndex((beat) => beat.cue?.visual === "reveal");
  return from < 0 ? "" : won.slice(from).map((beat) => beat.text ?? "").join(" ");
}

test("no first-run event says a case's reveal before its fight", () => {
  const live = readdirSync(new URL("arcs/", ROOT)).map((file) => read(`arcs/${file}`)).filter((arc) => arc.status === "live").flatMap((arc) => arc.chapters);
  const spoiled = [];
  for (const chapterId of live.filter((id) => existsSync(new URL(`chapters/${id}/events.json`, ROOT)))) {
    const reveal = new Set(runsOf(revealOf(chapterId)));
    for (const event of read(`chapters/${chapterId}/events.json`).filter((entry) => !entry.replayOnly)) {
      const shared = runsOf(event.text.map((part) => part.text).join(" ")).filter((run) => reveal.has(run));
      if (shared.length) spoiled.push(`${event.id}: "${shared[0]}"`);
    }
  }
  assert.deepEqual(spoiled, [], "a first-run event leaves the reveal to the fight");
});

test("the check catches an event that states the reveal word for word", () => {
  const reveal = new Set(runsOf("On the back: “Deposits held by Events. Crew paid on completion.”"));
  assert.ok(runsOf("Minutes. Deposits held by Events, as of Friday.").some((run) => reveal.has(run)));
  assert.equal(runsOf("one hundred and fifty seats").length, 0, "counts are not a reveal");
});
