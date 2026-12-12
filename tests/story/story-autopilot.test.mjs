// The Autopilot (owner, Dec 12: the Auto-roll and Auto-steer boxes showed for half a second at a time while auto-play
// rolled, too quick to tap). One control in the dock, rendered for every decision rather than inside the dice (which
// a roll, a hop or a sheet swaps out), 44px modes, and a hold while a finger or the keyboard is on it.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import "../helpers/tsx-hooks.mjs";
const { autopilotMode, autopilotPrefs } = await import("../../app/story/story-autopilot.tsx");

test("three modes map to the saved preferences and back: Off, Roll, Roll + path", () => {
  for (const mode of ["off", "roll", "steer"]) assert.equal(autopilotMode(autopilotPrefs(mode)), mode);
  assert.deepEqual(autopilotPrefs("off"), { roll: false, steer: false });
  assert.deepEqual(autopilotPrefs("steer"), { roll: true, steer: true });
  assert.equal(autopilotMode({ roll: false, steer: true }), "off", "steering needs rolling");
});

test("the control is mounted by the dock for every decision, never by the dice, so auto-play cannot take it away", () => {
  const play = readFileSync("app/story/story-play.tsx", "utf8");
  const dock = play.slice(play.indexOf('<footer className="saga-dock">'), play.indexOf("</footer>"));
  assert.ok(dock.indexOf("<Autopilot") >= 0 && dock.indexOf("<Autopilot") < dock.indexOf('(decision.kind === "roll" || decision.kind === "keep") ?'), "outside the roll/keep branch");
  // While it is held, auto-play takes no step.
  assert.match(play, /const autoNext = prefs\.autoRoll && sheetsOpen && !peek && !autoHeld/);
  const dice = readFileSync("app/story/story-dice.tsx", "utf8");
  assert.doesNotMatch(dice, /Auto-roll|Auto-steer|StopAuto|AutoControls/);
});

test("modes are native radio buttons, 44px, and a tap does not hold the run it just started", () => {
  const control = readFileSync("app/story/story-autopilot.tsx", "utf8");
  assert.match(control, /<fieldset[\s\S]*<legend>Autopilot<\/legend>/);
  assert.match(control, /type="radio"/);
  assert.match(control, /matches\(":focus-visible"\)/, "only keyboard focus holds");
  const css = readFileSync("app/story/story.css", "utf8");
  assert.match(css, /\.saga-autopilot-mode \{[^}]*min-height: 44px/);
});
