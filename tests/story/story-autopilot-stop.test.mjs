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
  assert.match(bar, /Stop autopilot<\/> : stopping === "after-roll"/);
  assert.match(bar, /Stopping after this roll…/);
  assert.match(bar, /aria-live="polite"/);
  assert.match(bar, /event\.key === "Escape"/);
  const css = readFileSync("app/story/story.css", "utf8");
  assert.match(css, /\.saga-stopbar \{ position: fixed;/);
  assert.match(css, /\.saga-stopbar-button \{[^}]*min-height: 48px/);
  // The bar never covers the board's top stats row: while it shows, the screen reserves its height.
  assert.match(bar, /\{place\.kind === "bar" && <span className="saga-stopbar-space" hidden \/>\}\{hostInto\(place\.into,/, "a bar's marker stays in the screen even when the bar portals into a dialog");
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

test("on a phone Stop is a 44px control in the dock, at an open sheet's foot or first in a bout reel's trailing row, never a bar over the head (lead, Dec 22; #630)", () => {
  const bar = readFileSync("app/story/story-stopbar.tsx", "utf8");
  assert.match(bar, /const PHONE_QUERY = "\(max-width: 720px\), \(max-height: 520px\) and \(pointer: coarse\)";/, "the mat's own phone test: upright, and on its side");
  assert.match(bar, /const sheet = host\.matches\("\.saga-sheet"\) \? host\.querySelector<HTMLElement>\("\.saga-sheet-paper"\) : null;\s*if \(phone && sheet\) return \{ kind: "sheet", into: sheet, sheet \};/, "in a sheet on a phone, at its foot");
  assert.match(bar, /const reelRow = phone \? host\.querySelector<HTMLElement>\(":scope > \.bout-reel__after > \.bout-reel__slot"\) : null;\s*return reelRow \? \{ kind: "reel", into: reelRow \} : \{ kind: "bar", into: host, sheet \};/, "in a bout reel on a phone, first in its trailing row (#630); in a scene, the bar as before");
  const reelCss = readFileSync("app/story/story.css", "utf8");
  assert.match(reelCss, /\.saga-stopbar\.is-reel \{ position: static; flex: 1 1 auto;/, "in the reel's flow, in one compact row with Stay");
  assert.match(reelCss, /\.saga-stopbar\.is-reel \.saga-stopbar-button \{ min-height: 44px;/);
  assert.match(reelCss, /\.saga-stopbar:is\(\.is-dock, \.is-sheet, \.is-reel\) \{ width: auto; translate: none; box-shadow: none; \}/, "in the flow it drops the wide bar's shape, on a phone 861px or wider too");
  assert.match(bar, /return phone && dock \? \{ kind: "dock", into: dock \} : \{ kind: "bar", into: null \};/, "tablets and desktops keep the bar");
  const play = readFileSync("app/story/story-play.tsx", "utf8");
  assert.match(play, /<footer className="saga-dock"><StopSlot \/>/, "the dock offers Stop its place, first");
  const css = readFileSync("app/story/story.css", "utf8");
  assert.match(css, /\.saga-stopbar\.is-dock \.saga-stopbar-button \{ min-height: 44px;/);
  assert.match(css, /\.saga-stopbar\.is-sheet \{ position: static;/, "the sheet's last item, in the flow: never over an option (axe target-size at 844x390)");
  assert.match(css, /\.saga-stopbar\.is-sheet \.saga-stopbar-button \{ min-height: 44px;/);
});

test("pressed, Stop stays as a status in the same place: the same element, still focusable (lead and A11y, Dec 22)", () => {
  const bar = readFileSync("app/story/story-stopbar.tsx", "utf8");
  assert.match(bar, /<button type="button" className="saga-stopbar-button" aria-disabled=\{on \? undefined : "true"\} onClick=\{on \? stop : undefined\}>/, "one button: aria-disabled, never disabled or removed, so focus stays on it");
  assert.doesNotMatch(bar, /<p className="saga-stopbar-note">/, "no swap to a paragraph, which dropped focus to the page");
  assert.match(readFileSync("app/story/story.css", "utf8"), /\.saga-stopbar-button\[aria-disabled="true"\] \{/);
});

test("pressed inside a sheet, the status takes the paper's ink: the bar's on-ink cream would vanish on the sheet", () => {
  const css = readFileSync(new URL("../../app/story/story.css", import.meta.url), "utf8");
  assert.match(css, /\.saga-stopbar\.is-sheet \.saga-stopbar-button\[aria-disabled="true"\] \{ color: var\(--pf-ink\); \}/);
});
