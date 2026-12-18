// Design study W2-22 (QS-1): Quick Start's first turn is a mini-mat drill. The phases I.Y.A.H. sit on a rail with the
// current one lit (aria-current="step"), Basic Jab moves from the hand onto the mat when played, Focus counts 0 → 1, and
// the drill's own "1 of 3" counter is gone: the briefing's ‹ › pager ("First turn · 1 of 6") stays the only count.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { drillState, DRILL_PHASES, FIRST_TURN } from "../../app/learn/first-turn-drill-state.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const drill = read("app/learn/first-turn-drill.tsx");
const pages = read("app/learn/reference-pages.tsx");
const css = read("app/learn/first-turn-drill.css");

test("the mat follows the drill: the phase, where Basic Jab is and the Focus", () => {
  assert.deepEqual(DRILL_PHASES.map((phase) => phase.letter).join(""), "IYAH");
  assert.deepEqual(drillState(0), { phase: "Initiate", jabPlayed: false, focus: 0, step: FIRST_TURN[0], done: false });
  assert.deepEqual(drillState(1), { phase: "Yell", jabPlayed: false, focus: 0, step: FIRST_TURN[1], done: false });
  assert.deepEqual(drillState(2), { phase: "Ascend", jabPlayed: true, focus: 1, step: FIRST_TURN[2], done: false });
  assert.deepEqual(drillState(3), { phase: "Ascend", jabPlayed: true, focus: 1, step: null, done: true });
});

test("the drill drops its inner count; the pager keeps the only one", () => {
  assert.doesNotMatch(drill + pages, /of \{FIRST_TURN\.length\}/);
  assert.match(pages, /<PageTabs id="quickstart" label="Briefing topics" tabs=\{QUICKSTART_STEPS\} value=\{step\} onChange=\{turnTo\} nameCurrent>/);
  assert.match(pages, /\{step === "first-turn" && <FirstTurnDrill jabArt=\{starterJabArtUrl\} \/>\}/);
});

test("the phase rail says where you are to a screen reader too", () => {
  assert.match(drill, /<ol className="mini-mat-phases" aria-label="Turn phases">/);
  assert.match(drill, /aria-current=\{phase\.name === state\.phase \? "step" : undefined\}/);
  assert.match(drill, /<div role="status" className="mini-mat-say">/);
});

test("the mat is paper on tokens, with 44px actions and motion only when asked for", () => {
  assert.match(css, /\.mini-mat-actions \.button \{ min-height: 44px; \}/);
  assert.doesNotMatch(css, /#[0-9a-f]{3,6}\b/i, "tokens only, both themes");
  assert.doesNotMatch(css, /--pf-(green|guard)/);
  assert.match(css, /@media \(prefers-reduced-motion: no-preference\)/);
});
