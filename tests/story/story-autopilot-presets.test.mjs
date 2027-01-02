// Story Auto-continue presets (lead, Jan 2; content/story/autopilot-presets.json; engine/story/autopilot-presets.mjs):
// Careful, Steady and Push say which bouts Auto fights and which gameplay stops it decides. They change only where
// Auto-continue stops: Steady is exactly Auto-continue before presets, and on any preset Auto's move is either none
// (the board waits for the player) or Steady's own. Every wait says in one line why it stopped, and the choice is kept
// in Story's settings record.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import "../helpers/tsx-hooks.mjs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { demoEnv } from "../helpers/story-fixtures.mjs";
import { createChapterRun, step } from "../../engine/story/chapter-run.mjs";
import { BOUT_KINDS } from "../../engine/story/bouts.mjs";
import { autoAction, autoChoreStep, autoPlayStep, simBout } from "../../engine/story/sim.mjs";
import { AUTOPILOT_PRESETS, CHORE_KINDS, autopilotPreset, decidesOn, fightsKindOnAuto, readAutopilotPresetId, validateAutopilotPresets, whyStoryStopped } from "../../engine/story/autopilot-presets.mjs";

const { AutoContinueBar, fightsOnAuto } = await import("../../app/story/story-auto-continue.tsx");
const ENV = demoEnv();
const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const CHAPTERS = [...ENV.pkg.arcs.values()].filter((arc) => arc.act === "I" || arc.act === "II").map((arc) => ({ arcId: arc.id, chapterId: arc.chapters[0] }));

test("the presets are data: three of them, Steady by default and exactly Auto-continue before presets", () => {
  assert.deepEqual(validateAutopilotPresets(AUTOPILOT_PRESETS, BOUT_KINDS), []);
  assert.deepEqual(AUTOPILOT_PRESETS.list.map((preset) => preset.label), ["Careful", "Steady", "Push"]);
  const steady = autopilotPreset(AUTOPILOT_PRESETS.default);
  assert.equal(steady.label, "Steady");
  assert.deepEqual(steady.fights, ["fight", "carbon"], "the routine kinds, as before");
  assert.deepEqual([...steady.decides].sort(), [...CHORE_KINDS].sort(), "every gameplay stop, as before");
  assert.equal(validateAutopilotPresets({ ...AUTOPILOT_PRESETS, list: [{ id: "x", label: "X", line: "x", fights: ["brawl"], decides: ["scene"] }], default: "x" }, BOUT_KINDS).length, 2, "an unknown bout kind and a stop Auto may never take");
});

test("Careful leaves every pick, route and pair to the player; Push fights elites and leaves each crossroads", () => {
  assert.deepEqual(decidesOn("careful"), []);
  assert.deepEqual([...decidesOn("push")].sort(), ["choice", "pair"]);
  for (const id of ["careful", "steady", "push"]) {
    assert.equal(fightsOnAuto({ kind: "fight" }, id), true, `${id}: a fight`);
    assert.equal(fightsOnAuto({ kind: "boss" }, id), false, `${id}: the boss always stops the chain`);
    assert.equal(fightsOnAuto({ kind: "some-new-kind" }, id), false, `${id}: a kind added later waits for the player`);
  }
  assert.equal(fightsKindOnAuto("careful", "elite"), false);
  assert.equal(fightsKindOnAuto("steady", "elite"), false);
  assert.equal(fightsKindOnAuto("push", "elite"), true);
  assert.equal(fightsOnAuto({ kind: "elite" }), false, "no preset given: Steady");
});

test("a preset changes only where Auto stops: on every board state its move is none or Steady's own", () => {
  const seen = { careful: 0, push: 0 };
  for (const chapter of CHAPTERS) for (const seed of [1, 2]) {
    let state = createChapterRun(ENV, { ...chapter, seed });
    for (let guard = 0; guard < 1500 && state.status === "active"; guard += 1) {
      if (state.queue[0]?.kind === "bout") { state = step(ENV, state, simBout(ENV, state)).state; continue; }
      const steady = autoChoreStep(ENV, state, { decides: decidesOn("steady") });
      assert.deepEqual(steady, autoChoreStep(ENV, state), "Steady is the engine's default");
      for (const id of ["careful", "push"]) {
        const move = autoChoreStep(ENV, state, { decides: decidesOn(id) });
        if (move) assert.deepEqual(move, steady, `${id} takes Steady's move`);
        else if (steady) seen[id] += 1;
      }
      const auto = autoPlayStep(ENV, state, { steer: true }) ?? steady;
      state = step(ENV, state, auto?.action ?? autoAction(ENV, state)).state;
    }
  }
  assert.ok(seen.careful > 0, "Careful hands back stops Steady takes");
  assert.ok(seen.push > 0 && seen.push < seen.careful, "Push hands back fewer (its crossroads only)");
});

test("every wait says in one line why it stopped", () => {
  for (const line of Object.values(AUTOPILOT_PRESETS.why)) assert.match(line, /^Stopped: \S/);
  assert.equal(whyStoryStopped({ kind: "bout", boutKind: "elite" }), "Stopped: an elite ahead");
  assert.equal(whyStoryStopped({ kind: "bout", boutKind: "boss" }), "Stopped: a boss ahead");
  assert.equal(whyStoryStopped({ kind: "choice", source: "event" }), "Stopped: an event for you to answer");
  assert.equal(whyStoryStopped({ kind: "branch" }), "Stopped: a crossroads");
  assert.equal(whyStoryStopped({ kind: "levelUp" }), "Stopped: a tier-up to choose");
  assert.equal(whyStoryStopped({ kind: "keep" }), null, "no line for a move Auto-continue always plays");
  // The line leads the Autopilot's cue, which screen readers hear (CampaignControlStatus announce), only on Auto-continue.
  const play = read("app/story/story-play.tsx");
  // Only where Auto-continue itself would not move (the pure engine step, not a moment's hold on the Autopilot).
  assert.match(play, /const why = stopWhy\(decision, prefs\.autoFight && !busy && !chain\.takesBout && !popUpHold && !autoStepFor\(env, run\.state, decision, prefs\)\);/);
  assert.match(play, /waitsFor=\{popUpHold \? POP_UP_WORDS\[popUpHold\] : waitWords\(decision, why\)\}/);
  assert.match(read("app/story/story-autopilot.tsx"), /<CampaignControlStatus className="saga-autopilot-cue" [^>]*next=\{next\} announce \/>/);
  // A sheet covers the dock: while one is open the line heads it too, on every screen, and only while Auto waits.
  assert.match(play, /<StopAutopilot on=\{prefs\.autoRoll\} busy=\{busy\} why=\{why\}/);
  assert.match(read("app/story/story-stopbar.tsx"), /\{on && why && place\.sheet && createPortal\(<p className="saga-sheet-why">\{why\}<\/p>, place\.sheet\)\}/);
  assert.match(read("app/story/story.css"), /\.saga-sheet-why \{ order: -1;/);
});

test("the preset is kept in Story's settings; an unknown one reads as Steady", () => {
  assert.equal(readAutopilotPresetId("push"), "push");
  assert.equal(readAutopilotPresetId("turbo"), AUTOPILOT_PRESETS.default);
  assert.equal(readAutopilotPresetId(undefined), AUTOPILOT_PRESETS.default);
  assert.match(read("app/story/story-prefs.ts"), /autoPreset: readAutopilotPresetId\(stored\.autoPreset\)/);
  assert.match(read("app/story/story-play.tsx"), /onPreset=\{\(autoPreset\) => savePrefs\(\{ \.\.\.prefs, autoPreset \}\)\}/);
});

test("the bar's presets are one radio group of 44px tabs, the chosen one checked", () => {
  const html = renderToStaticMarkup(createElement(AutoContinueBar, { view: "watch", onView: () => {}, merit: 0, events: false, onEvents: () => {}, preset: "push", onPreset: () => {} }));
  assert.match(html, /role="radiogroup" aria-label="Where Auto stops"/);
  for (const preset of AUTOPILOT_PRESETS.list) assert.match(html, new RegExp(`role="radio" aria-checked="${preset.id === "push"}"[^>]*>${preset.label}<`));
  assert.match(read("app/story/story-auto-continue.css"), /\.saga-continue-view \{ min-height: 44px;/);
});

test("no preset, bout kind or fighter decides anything in code", () => {
  const engine = read("engine/story/autopilot-presets.mjs");
  for (const preset of AUTOPILOT_PRESETS.list) assert.doesNotMatch(engine, new RegExp(`["']${preset.id}["']`), preset.id);
  assert.doesNotMatch(engine, /["'](elite|boss|fight|carbon)["']/);
  assert.doesNotMatch(read("app/story/story-auto-continue.tsx"), /new Set\(\["fight", "carbon"\]\)/, "the routine kinds come from data");
});
