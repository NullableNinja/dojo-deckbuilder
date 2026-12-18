// Event context strip: the exam/event facts (Lesson, Goal…) must wrap, never clip, on a phone.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../../app/mat/event-context-strip.css", import.meta.url), "utf8");
const rule = (selector) => css.match(new RegExp(`(?:^|\\n)${selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*\\{([^}]*)\\}`))?.[1] ?? "";

test("facts wrap at every width instead of clipping behind a fade", () => {
  const facts = rule(".event-context-facts");
  assert.match(facts, /flex-wrap:\s*wrap/);
  assert.doesNotMatch(facts, /nowrap|overflow:\s*hidden|mask-image/);
});

test("fact labels are at least 12px", () => {
  const size = Number(rule(".event-context-facts dt").match(/font:\s*\d+\s+(\d+)px/)?.[1]);
  assert.ok(size >= 12, `dt is ${size}px`);
});
