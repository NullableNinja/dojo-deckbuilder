// Phones held sideways (mobile re-score #6, after W2-01's Quarterly Review): Story's arc picker, Case Files, the Corporate
// Ladder's pick and the Pack Counter lay their hero beside their action, so the action is on the first screen of an
// 844x390 phone and a pinned button never stands on the hero.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(path, "utf8");
const SIDEWAYS = "@media (min-width: 640px) and (max-width: 1099px) and (max-height: 500px) and (orientation: landscape) {";
const block = (file) => {
  const css = read(file), at = css.indexOf(SIDEWAYS);
  assert.ok(at >= 0, `${file} has the sideways two-column block`);
  return css.slice(at, css.indexOf("\n}", at));
};

test("Case Files: the Boss art on the left, the case and its pinned Start on the right", () => {
  const css = block("app/play/cases.css");
  // Only a briefing with Boss art splits (Codex review): the others have nothing for the left column.
  assert.match(css, /\.case-briefing:has\(> \.case-preview\) \{ grid-template-columns: minmax\(0, 5fr\) minmax\(0, 7fr\);/);
  assert.match(css, /\.case-briefing:has\(> \.case-preview\) > \.case-preview \{ grid-column: 1; grid-row: 1 \/ span 12;/);
  assert.match(css, /\.cases-panel__head > div, \.case-picker-label \{ position: absolute;[^}]*clip-path: inset\(50%\)/, "the title is read, not drawn");
  assert.match(css, /\.cases-panel__tally \{ display: flex;/, "the closed tally stays, on one line");
});

test("Story: the act's covers on the left, the arc and its chapters on the right", () => {
  const css = block("app/story/story.css");
  assert.match(css, /\.saga-arcs \{ max-width: 860px; grid-template-columns: minmax\(0, 5fr\) minmax\(0, 6fr\);/);
  assert.match(css, /\.saga-arcs > \.saga-arcs-head \{ grid-column: 1; grid-row: 1 \/ span 12;/);
});

test("The Pack Counter: the bag keeps the right column and Open pins in the left", () => {
  const css = read("app/collection/pack-counter.css");
  const rules = css.slice(css.indexOf("Sideways (mobile re-score #6)"));
  assert.ok(rules.includes(SIDEWAYS), "inside the sideways query");
  assert.match(rules, /\.pack-counter-bag \{ grid-column: 2; grid-row: 1 \/ span 3;/);
  assert.match(rules, /\.pack-counter-hero > :not\(\.pack-counter-bag\) \{ grid-column: 1; \}/);
});

test("The Ladder's climbs are one line and the first-visit card's actions stand beside its words", () => {
  assert.match(block("app/ladder/ladder.css"), /\.field-variants small \{ position: absolute;/);
  const card = read("app/ui/hero-card.css");
  assert.ok(card.includes(SIDEWAYS.replace(" {", "")), "the hero card has the sideways rule");
  // Beside the words only when the card itself has the room (Codex review: in Story's narrow column it stays stacked).
  assert.match(card, /@container hero-card \(min-width: 36rem\) \{[^@]*\.hero-card__actions \{ grid-column: 2; grid-row: 1 \/ span 3; width: 15rem; flex-direction: column;/);
});
