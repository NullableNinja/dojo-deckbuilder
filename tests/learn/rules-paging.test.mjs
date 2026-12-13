// Rules on a phone read one section per view, with Next (owner call LP-5). These test the paging rule itself
// (app/learn/rules-paging.ts), not the source text of the reader.
import test from "node:test";
import assert from "node:assert/strict";
import { sectionView } from "../../app/learn/rules-paging.ts";

const sections = [{ id: "a" }, { id: "b" }, { id: "c" }];

test("on a phone a chapter shows one section, its intro only on the first page", () => {
  const first = sectionView(sections, "a", true);
  assert.deepEqual(first.shown.map((section) => section.id), ["a"]);
  assert.equal(first.showIntro, true);
  assert.equal(first.onLastPage, false, "the footer and its certification wait for the last section");
  const middle = sectionView(sections, "b", true);
  assert.deepEqual(middle.shown.map((section) => section.id), ["b"]);
  assert.equal(middle.at, 1);
  assert.equal(middle.showIntro, false);
  assert.equal(sectionView(sections, "c", true).onLastPage, true);
});

test("a search hit in the intro shows the intro on any page", () => {
  assert.equal(sectionView(sections, "c", true, true).showIntro, true);
});

test("an unknown section opens the first page", () => {
  const view = sectionView(sections, "nope", true);
  assert.equal(view.at, 0);
  assert.equal(view.pageSection?.id, "a");
});

test("wide screens show the whole chapter on one scroll with its footer", () => {
  const view = sectionView(sections, "b", false);
  assert.equal(view.pageSection, undefined);
  assert.deepEqual(view.shown.map((section) => section.id), ["a", "b", "c"]);
  assert.equal(view.showIntro, true);
  assert.equal(view.onLastPage, true);
});

test("a chapter with no sections is one page with its footer", () => {
  const view = sectionView([], "", true);
  assert.deepEqual(view.shown, []);
  assert.equal(view.onLastPage, true);
  assert.equal(view.showIntro, true);
});

test("a section-less intro is cut into parts between blocks, never inside a bullet run", async () => {
  const { introParts, partOf } = await import("../../app/learn/rules-paging.ts");
  const p = (words) => ({ words, bullet: false });
  const b = (words) => ({ words, bullet: true });
  assert.deepEqual(introParts([p(100), p(50), p(40), p(200), p(10)], 160), [[0, 2], [2, 3], [3, 4], [4, 5]]);
  assert.deepEqual(introParts([p(150), b(20), b(20), b(20), p(10)], 160), [[0, 1], [1, 5]], "a bullet list stays on one part");
  assert.deepEqual(introParts([p(30), p(30)], 160), [[0, 2]], "a short intro is one part");
  assert.deepEqual(introParts([], 160), []);
  const parts = [[0, 2], [2, 5]];
  assert.equal(partOf(parts, 3), 1);
  assert.equal(partOf(parts, 0), 0);
  assert.equal(partOf(parts, 9), 0, "an unknown block opens the first part");
});
