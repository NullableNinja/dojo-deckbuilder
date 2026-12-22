// Sideways splits only where there is something to split (#421, Codex review): a briefing splits only around its Boss
// art, and a hero card puts its actions beside its words only when the card itself has the room.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("a briefing splits into two columns only when it has Boss art for the left one", () => {
  const css = read("app/play/cases.css");
  assert.match(css, /\.case-briefing:has\(> \.case-preview\) \{ grid-template-columns: minmax\(0, 5fr\) minmax\(0, 7fr\);/);
  assert.doesNotMatch(css, /\n  \.case-briefing > \* \{ grid-column: 2;/, "never every briefing's children in the right column");
});

test("a hero card splits by its own width (a container), not the window's", () => {
  const css = read("app/ui/hero-card.css");
  assert.match(css, /\.hero-card \{ container: hero-card \/ inline-size; grid-template-columns: minmax\(0, 1fr\) min-content;/);
  assert.match(css, /\.hero-card > \* \{ grid-column: 1 \/ -1; \}/, "stacked until the card has the room");
  assert.match(css, /@container hero-card \(min-width: 36rem\) \{/);
});
