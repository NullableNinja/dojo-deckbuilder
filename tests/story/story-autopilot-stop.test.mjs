// Stop autopilot (owner, Dec 12: "there is no big red button ... to stop the auto rolling"). While Autopilot is on, one
// pinned Stop bar; a stop mid-chain halts at the next safe point with the run intact, because the run is its seed and
// action log, saved after every step: whatever the chain had done is kept, and nothing more is rolled.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { demoEnv } from "../helpers/story-fixtures.mjs";
import { createChapterRun, replay, step } from "../../engine/story/chapter-run.mjs";
import { autoAction, autoPlayStep } from "../../engine/story/sim.mjs";

const ENV = demoEnv();

test("a stop mid-chain keeps every step the chain took, and the run replays to the same state", () => {
  const start = createChapterRun(ENV, { arcId: "arc-parry", chapterId: "parry-1", seed: 31 });
  let state = start;
  const actions = [];
  // The opening scene is the player's to read: take it by hand first.
  while (state.queue.length) { const action = autoAction(ENV, state); actions.push(action); state = step(ENV, state, action).state; }
  // Autopilot takes steps until it stops itself (something that matters) or is stopped after three.
  for (let taken = 0; taken < 3; taken += 1) {
    const next = autoPlayStep(ENV, state, { steer: true });
    if (!next) break;
    actions.push(next.action);
    state = step(ENV, state, next.action).state;
  }
  assert.ok(actions.length > 0, "the chain took a step");
  // Stopped: the saved log is the steps taken; replaying it gives the state on screen, so nothing is lost.
  assert.deepEqual(replay(ENV, start, actions), state);
  // And the player can carry on by hand from there: the next decision is still offered.
  assert.ok(state.status === "active");
});

test("the Stop bar is pinned outside the dock and the sheets, shown whenever Autopilot is on, and Escape stops it", () => {
  const play = readFileSync("app/story/story-play.tsx", "utf8");
  const bar = readFileSync("app/story/story-stopbar.tsx", "utf8");
  const at = play.indexOf("<StopAutopilot on={prefs.autoRoll}");
  assert.ok(at > 0 && at < play.indexOf('<footer className="saga-dock">'), "outside the dock, mounted for as long as Autopilot is on");
  assert.match(bar, /if \(!on && !stopping\) return null;/, "shown for as long as Autopilot is on, not per step");
  assert.match(bar, /createPortal\(node, host\)/, "moves into an open modal so it is never behind an inert page");
  assert.match(bar, />Stop autopilot<\/button>/);
  assert.match(bar, /Stopping after this roll…/);
  assert.match(bar, /aria-live="polite"/);
  assert.match(bar, /event\.key === "Escape"/);
  const css = readFileSync("app/story/story.css", "utf8");
  assert.match(css, /\.saga-stopbar \{ position: fixed;/);
  assert.match(css, /\.saga-stopbar-button \{[^}]*min-height: 48px/);
  // The bar never covers the board's top stats row: while it shows, the screen reserves its height.
  assert.match(bar, /<span className="saga-stopbar-space" hidden \/>\{hostInto\(host,/, "a marker stays in the screen even when the bar portals into a dialog");
  assert.match(css, /\.saga-page\.is-board \.saga-screen:has\(> \.saga-stopbar-space\) \{ --saga-stopbar-reserve: 63px; padding-top: var\(--saga-stopbar-reserve\); \}/);
});

test("phone landscape: the dice tray steps out of the side column while Autopilot runs, and its line says so on screen (owner, Dec 13)", () => {
  const css = readFileSync("app/story/story.css", "utf8");
  const landscape = css.slice(css.indexOf("@media (max-width: 860px) and (max-height: 560px) and (orientation: landscape)"));
  const block = landscape.slice(0, landscape.indexOf("\n}\n"));
  assert.match(block, /\.saga-dock:has\(> \.saga-autopilot\.is-running\) > \.saga-dice \{ display: none; \}/, "hidden only while Autopilot is moving the run");
  assert.match(block, /\.saga-dock:has\(> \.saga-autopilot\.is-running\) \.saga-autopilot-note \{ position: static;/, "the Autopilot's status line shows instead");
  const play = readFileSync("app/story/story-play.tsx", "utf8");
  const dock = play.slice(play.indexOf('<footer className="saga-dock">'));
  assert.ok(dock.indexOf("<Autopilot ") < dock.indexOf("<SagaDice "), "the Autopilot is the dock's own child, beside the tray");
});
