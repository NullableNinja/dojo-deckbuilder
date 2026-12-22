// Every live case says its own lines: no line of six or more words (beat text, choice and event options, event text,
// torn pages) appears in two cases. Short shared phrases ("Walk away", "Just reconciling!") are below the bar.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";

const ROOT = new URL("../../content/story/packages/act-one-invoices/", import.meta.url);
const read = (path) => JSON.parse(readFileSync(new URL(path, ROOT), "utf8"));
const normal = (text) => text.toLowerCase().replace(/[“”"'’.,!?;:()]/g, "").replace(/\s+/g, " ").trim();

function linesOf(chapterId) {
  const lines = [];
  for (const scene of Object.values(read(`chapters/${chapterId}/script.json`).scenes)) {
    for (const beat of scene.beats ?? []) lines.push(beat.text, beat.prompt, ...(beat.options ?? []).map((option) => option.label));
  }
  if (existsSync(new URL(`chapters/${chapterId}/events.json`, ROOT))) {
    for (const event of read(`chapters/${chapterId}/events.json`)) {
      lines.push(...event.text.map((part) => part.text), ...event.options.filter((option) => !option.walkAway).map((option) => option.label));
    }
  }
  lines.push(read(`chapters/${chapterId}/chapter.json`).consolation?.tornPage?.text);
  return lines.filter(Boolean).map(normal).filter((line) => line.split(" ").length >= 6);
}

test("no line of six or more words appears in two live cases", () => {
  const live = readdirSync(new URL("arcs/", ROOT)).map((file) => read(`arcs/${file}`)).filter((arc) => arc.status === "live").flatMap((arc) => arc.chapters);
  const seen = new Map();
  for (const chapterId of live) for (const line of new Set(linesOf(chapterId))) seen.set(line, [...(seen.get(line) ?? []), chapterId]);
  const reused = [...seen].filter(([, chapters]) => chapters.length > 1).map(([line, chapters]) => `${chapters.join(", ")}: ${line}`);
  assert.deepEqual(reused, [], "each case writes its own lines");
});
