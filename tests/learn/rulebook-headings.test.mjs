// The rulebook's chapters read as headed sections. A heading typed as a plain paragraph renders as body text, so the
// reader shows no heading and the phone pager cannot page to it (owner, Dec 17: "Welcome chapter gets real section headings").
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const readJson = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const canonical = readJson("../../content/rules.json");
const generated = readJson("../../app/data/rules.json");

/** A heading-shaped paragraph: one short line with no sentence stop, or one short question. */
const looksLikeHeading = (block) => block.kind === "paragraph" && block.text.length <= 40 && !/[.!:]$/.test(block.text.trim());

test("the Welcome chapter is split into headed sections", () => {
  const welcome = canonical.chapters.find((chapter) => chapter.id === "1-welcome-to-paper-fu");
  assert.deepEqual(welcome.sections.map((section) => section.title), ["The Department", "What Kind of Game Is This?"]);
  for (const section of welcome.sections) assert.ok(section.content.length > 0, section.id);
});

test("no chapter types a heading as a plain paragraph", () => {
  assert.ok(canonical.chapters.length > 0, "chapters to read");
  for (const chapter of canonical.chapters) {
    const blocks = [...chapter.intro, ...chapter.sections.flatMap((section) => section.content)];
    assert.deepEqual(blocks.filter(looksLikeHeading).map((block) => block.text), [], chapter.id);
  }
});

test("the generated rulebook matches the canonical one", () => {
  assert.deepEqual(generated.chapters, canonical.chapters);
});
