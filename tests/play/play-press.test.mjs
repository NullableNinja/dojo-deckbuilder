// Design study W1-08 and W1-19. One action, one name: Play's phone ticket, rules step and ready bar all say the same
// start label. And the signature fight button presses on touch: no hover lift that sticks after a tap, a press state
// that composes with each page's tilt, and under reduced motion the press shows by its shadow alone.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("Play's start button has one label in every place it appears", () => {
  const setup = read("app/play/play-setup.tsx");
  assert.doesNotMatch(setup, /launchLabel|Open the Quick Duel mat|short="Fight"/);
  assert.equal((setup.match(/const startLabel = /g) ?? []).length, 1);
  assert.match(setup, /<ReadyBar summary=\{readySummary\} label=\{startLabel\}/);
  assert.match(setup, /startLabel=\{startLabel\} launchDisabled=/, "the rules step");
  const bar = read("app/play/play-stepper.tsx");
  assert.doesNotMatch(bar, /play-ready__short|play-ready__long|short =/);
  assert.doesNotMatch(read("app/play/play-stepper.css"), /play-ready__short|play-ready__long/, "no dead selectors left");
});

test("the fight button presses on touch and keeps its tilt", () => {
  const css = read("app/ui/globals.css");
  assert.match(css, /\.bout-fight:hover \{ translate: -2px -3px;/, "the lift uses translate, not a second transform");
  assert.match(css, /\.bout-fight:active \{ translate: 3px 4px; box-shadow: 1px 1px 0 var\(--pf-stage-edge\); transition-duration: 60ms; \}/);
  assert.match(css, /@media \(hover: none\), \(pointer: coarse\) \{ \.bout-fight:hover:not\(:active\) \{ translate: none;/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{ \.bout-fight:active \{ translate: none; \} @media \(hover: hover\) \{ \.bout-fight:hover \{ translate: none; \} \} \}/, "still still under reduced motion; the hover half only where hover exists (app feel #5)");
  assert.doesNotMatch(css, /\.bout-fight:hover \{ transform:/);
});
