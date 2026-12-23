// A fighter says "I'm <Name>." only on first meeting: once a case the player must have cleared has had them speak,
// no later case may open with their self-introduction again. "Must have cleared" follows each arc's opensAfter gate,
// so side cases that can be played in any order may each introduce a newcomer.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const ROOT = new URL("../../content/story/packages/act-one-invoices/", import.meta.url);
const read = (path) => JSON.parse(readFileSync(new URL(path, ROOT), "utf8"));
const SELF_INTRODUCTION = /^I'm [A-Z][^.]*\./;

function gateArcs(gate) {
  if (!gate) return [];
  if (gate.arcComplete) return [gate.arcComplete];
  return (gate.allOf ?? []).flatMap(gateArcs);
}

function beatsOf(arc) {
  return arc.chapters.flatMap((chapterId) => Object.values(read(`chapters/${chapterId}/script.json`).scenes).flatMap((scene) => scene.beats ?? []));
}

test("no fighter re-introduces themself in a case that follows their first meeting", () => {
  const arcs = new Map(readdirSync(new URL("arcs/", ROOT)).map((file) => read(`arcs/${file}`)).filter((arc) => arc.status === "live").map((arc) => [arc.id, arc]));
  const speakersOf = (arc) => new Set(beatsOf(arc).map((beat) => beat.speaker).filter(Boolean));
  const clearedBefore = (arc, seen = new Set()) => {
    for (const id of gateArcs(arc.opensAfter)) if (arcs.has(id) && !seen.has(id)) clearedBefore(arcs.get(id), seen.add(id));
    return seen;
  };
  const repeats = [];
  for (const arc of arcs.values()) {
    const met = new Set([...clearedBefore(arc)].flatMap((id) => [...speakersOf(arcs.get(id))]));
    for (const beat of beatsOf(arc)) if (beat.speaker && met.has(beat.speaker) && SELF_INTRODUCTION.test(beat.text ?? "")) repeats.push(`${arc.id}: ${beat.text}`);
  }
  assert.deepEqual(repeats, [], "a fighter the player has met says hello, not their name");
});
