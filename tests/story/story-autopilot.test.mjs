// The Autopilot (owner, Dec 12: the Auto-roll and Auto-steer boxes showed for half a second at a time while auto-play
// rolled, too quick to tap). One control in the dock, rendered for every decision rather than inside the dice (which
// a roll, a hop or a sheet swaps out), 44px modes, and a hold while a finger or the keyboard is on it.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import "../helpers/tsx-hooks.mjs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
const { Autopilot, autopilotMode, autopilotPrefs } = await import("../../app/story/story-autopilot.tsx");

test("four modes map to the saved preferences and back: Off, Auto-roll, Auto-path, Auto-continue", () => {
  for (const mode of ["off", "roll", "steer", "continue"]) assert.equal(autopilotMode(autopilotPrefs(mode)), mode);
  assert.deepEqual(autopilotPrefs("off"), { roll: false, steer: false, fight: false });
  assert.deepEqual(autopilotPrefs("steer"), { roll: true, steer: true, fight: false });
  assert.deepEqual(autopilotPrefs("continue"), { roll: true, steer: true, fight: true }, "Auto-continue is Auto-path that also fights");
  assert.equal(autopilotMode({ roll: false, steer: true }), "off", "steering needs rolling");
  assert.equal(autopilotMode({ roll: true, steer: false, fight: true }), "roll", "fighting needs steering");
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

test("modes are four native radio buttons in one labelled group, the saved mode checked, and the line says what it does", () => {
  const render = (mode, running, waitsFor) => renderToStaticMarkup(createElement(Autopilot, { mode, running, waitsFor, onChange: () => {}, onHold: () => {} }));
  const html = render("roll", false);
  assert.match(html, /^<fieldset[^>]*><legend>Autopilot<\/legend>/);
  assert.equal(html.match(/type="radio"/g)?.length, 4);
  assert.equal(html.match(/checked=""/g)?.length, 1);
  assert.match(html, /checked="" value="roll"/);
  assert.match(html, /You’re in control.*Waiting for your next decision\./);
  assert.match(render("roll", false, "Choose a die to keep."), /You’re in control.*Choose a die to keep\./);
  assert.match(render("steer", true), /class="saga-autopilot is-running"[\s\S]*Autopilot is in control.*Rolling and choosing a landing\. You choose at crossroads\./);
  assert.match(render("off", false), /You’re in control.*Roll and choose each move\./);
  assert.match(render("continue", true), /Autopilot is in control.*Auto plays the board, picks, routine bouts and a Spare Uniform after a knockdown\. You read the scenes, answer events, and start each elite and boss fight\./);
});

test("modes are 44px, and a tap does not hold the run it just started", () => {
  const control = readFileSync("app/story/story-autopilot.tsx", "utf8");
  assert.match(control, /matches\(":focus-visible"\)/, "only keyboard focus holds");
  const css = readFileSync("app/story/story.css", "utf8");
  assert.match(css, /\.saga-autopilot-mode \{[^}]*min-height: 44px/);
});

test("UX-14: the Autopilot says Off / Auto-roll / Auto-path / Auto-continue with a visible cue, and the dice say Roll dice", () => {
  const pilot = readFileSync(new URL("../../app/story/story-autopilot.tsx", import.meta.url), "utf8");
  assert.match(pilot, /\{ mode: "off", label: "Off" \}, \{ mode: "roll", label: "Auto-roll" \}, \{ mode: "steer", label: "Auto-path" \}, \{ mode: "continue", label: "Auto-continue" \}/);
  assert.match(pilot, /<CampaignControlStatus className="saga-autopilot-cue"/);
  assert.match(readFileSync(new URL("../../app/story/story-dice.tsx", import.meta.url), "utf8"), /<\/span>Roll dice\n/);
  const css = readFileSync(new URL("../../app/story/story.css", import.meta.url), "utf8");
  assert.match(css, /> \.saga-dock > \.saga-dice \{ order: -1; \}/, "a phone on its side shows Roll dice first, above the fold");
});
