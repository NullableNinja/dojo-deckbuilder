import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const story = JSON.parse(readFileSync(new URL("../../content/world-story.json", import.meta.url), "utf8"));
const rules = JSON.parse(readFileSync(new URL("../../content/rules.json", import.meta.url), "utf8"));

test("the world story has eight chapters with stable, unique section IDs", () => {
  const ids = story.sections.map((section) => section.id);
  assert.deepEqual(ids, ["world-01", "world-02", "world-03", "world-04", "world-05", "world-06", "world-07", "world-08"]);
  for (const section of story.sections) {
    assert.ok(section.title.trim(), `${section.id} has a title`);
    assert.ok(section.paragraphs.length > 0 && section.paragraphs.every((paragraph) => paragraph.trim()), `${section.id} has text`);
  }
});

test("the story keeps the canonical origin facts of rules chapter 1", () => {
  const text = story.sections.flatMap((section) => [section.title, ...section.paragraphs]).join(" ");
  for (const fact of ["Municipal Demonstration Expo", "Department of Competitive Safety", "TAX RECEIPTS", "Licensing Tournament"]) assert.ok(text.includes(fact), fact);
  assert.ok(rules.chapters.some((chapter) => chapter.number === 1), "rules chapter 1 is still there");
});
