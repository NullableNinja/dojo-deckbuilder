// Story auto-continue (owner, Dec 21: "Story Auto rolls into the next fight on its own, the same way the Ladder's
// auto-continue does"): the Autopilot's fourth mode fights routine bouts on Auto, Watch or Brief, files them through the
// board's one door for a bout the computer played, and stops for an elite, a boss, a story choice, a level-up or the
// end of the case. Stop after this fight hands back to Auto-path once the fight is filed.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import "../helpers/tsx-hooks.mjs";
import { hostHook } from "../helpers/hook-host.mjs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const { useStoryAutoContinue, fightsOnAuto, runMerit, AutoContinueBar, StopAfterToggle } = await import("../../app/story/story-auto-continue.tsx");
const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

const bout = (kind) => ({ kind: "bout", bout: { kind, protagonistId: "you", opponentId: "them" } });

/** The board as the chain sees it: what it passes each render, and what the chain asked of it. */
function hostChain(world) {
  const fights = [];
  let stops = 0;
  const failures = [];
  const host = hostHook(() => useStoryAutoContinue({ onMat: false, ...world, fight: (fought, view, failed) => { fights.push({ kind: fought.kind, view }); failures.push(failed); }, onStop: () => { stops += 1; } }));
  return { host, fights, failures, get stops() { return stops; } };
}

test("a routine bout is fought on Auto once, in the chosen view; an elite or a boss stops the chain for the player", () => {
  assert.equal(fightsOnAuto({ kind: "fight" }), true);
  assert.equal(fightsOnAuto({ kind: "carbon" }), true);
  assert.equal(fightsOnAuto({ kind: "elite" }), false);
  assert.equal(fightsOnAuto({ kind: "boss" }), false);
  assert.equal(fightsOnAuto({ kind: "some-new-kind" }), false, "a kind added later waits for the player until it is listed");

  const world = { on: true, view: "brief", decision: bout("fight"), ready: true, step: 18 };
  const chain = hostChain(world);
  assert.deepEqual(chain.fights, [{ kind: "fight", view: "brief" }]);
  assert.equal(chain.host.current.takesBout, true, "the bout sheet stays shut: the chain has the bout");
  chain.host.rerender();
  assert.equal(chain.fights.length, 1, "one launch per bout, however often the board renders");

  for (const kind of ["elite", "boss"]) {
    const stopped = hostChain({ ...world, decision: bout(kind) });
    assert.deepEqual(stopped.fights, [], `${kind}: the player chooses how to fight`);
    assert.equal(stopped.host.current.takesBout, false, `${kind}: its bout sheet opens`);
  }
  for (const decision of [{ kind: "choice" }, { kind: "levelUp" }, { kind: "scene" }, { kind: "over" }]) {
    assert.deepEqual(hostChain({ ...world, decision }).fights, [], `${decision.kind}: Autopilot stops as before`);
  }
});

test("the chain waits while anything else holds the board, and does nothing when Auto-continue is off", () => {
  const world = { on: true, view: "watch", decision: bout("fight"), ready: false, step: 4 };
  const chain = hostChain(world);
  assert.deepEqual(chain.fights, [], "a sheet, a hop, a hold or the pop-up: wait");
  world.ready = true;
  chain.host.rerender();
  assert.deepEqual(chain.fights, [{ kind: "fight", view: "watch" }], "the board is free: fight");
  const off = hostChain({ ...world, on: false });
  assert.deepEqual(off.fights, []);
  assert.equal(off.host.current.takesBout, false, "Auto-path, Auto-roll and Off leave the bout sheet to the player");
});

test("Stop after this fight hands back to Auto-path once the fight is filed, not before", () => {
  const world = { on: true, view: "watch", decision: bout("fight"), ready: true, step: 7 };
  const chain = hostChain(world);
  const html = () => renderToStaticMarkup(createElement(AutoContinueBar, { view: "watch", onView: () => {}, merit: 0 }));
  assert.match(html(), /aria-pressed="false" aria-label="Stop after this fight">Stop after<span class="saga-continue-stop-rest"> this fight<\/span>/);
  // The toggle is one value for the visit: the reel's ticker and the dock show the same one. Press it as a click does.
  hostHook(() => StopAfterToggle()).current.props.onClick();
  assert.match(html(), /aria-pressed="true" aria-label="Stop after this fight">Stop after<span class="saga-continue-stop-rest"> this fight<\/span>/);
  chain.host.rerender();
  assert.equal(chain.stops, 0, "the fight is still on");
  world.step = 8;
  world.decision = bout("fight"); // the run moved straight on to another routine bout
  chain.host.rerender();
  assert.equal(chain.stops, 1, "filed: Auto-continue steps back");
  assert.equal(chain.fights.length, 1, "before the next bout could launch");
  assert.match(html(), /aria-pressed="false" aria-label="Stop after this fight">Stop after<span class="saga-continue-stop-rest"> this fight<\/span>/, "and the toggle is ready for next time");
});

test("Stop after this fight pressed on the result, while the reel still holds the board, stops before the next bout", () => {
  // Ringside files the fight at the reel's last beat and holds the board (not ready) until the reel closes: the step has
  // already moved on when the player presses Stop on the WON screen.
  const world = { on: true, view: "watch", decision: bout("fight"), ready: true, step: 7 };
  const chain = hostChain(world);
  chain.host.rerender();
  assert.equal(chain.fights.length, 1, "the fight launched");
  world.step = 8;
  world.ready = false;
  chain.host.rerender();
  hostHook(() => StopAfterToggle()).current.props.onClick();
  world.ready = true;
  chain.host.rerender();
  assert.equal(chain.stops, 1, "the stop pressed during the hold is honoured");
  assert.equal(chain.fights.length, 1, "no next bout launches");
});

test("the run total adds every filed bout's Merit, and the dock's controls are 44px, labelled and in tokens", () => {
  assert.equal(runMerit([{ type: "roll" }, { type: "boutResult", pay: { merit: 166 } }, { type: "boutResult", pay: { merit: 122 } }, { type: "boutResult" }]), 288);
  const html = renderToStaticMarkup(createElement(AutoContinueBar, { view: "brief", onView: () => {}, merit: 288 }));
  assert.match(html, /role="group" aria-label="Auto-continue"/);
  assert.match(html, /role="radiogroup" aria-label="Show each fight"/);
  assert.match(html, /aria-checked="true"[^>]*>Brief</);
  assert.match(html, /\+288 Merit<\/b> this run/);
  const css = read("app/story/story-auto-continue.css");
  assert.match(css, /\.saga-continue-view \{[^}]*min-height: 44px/);
  assert.doesNotMatch(css, /#[0-9a-f]{3,6}\b|green/i, "tokens only, and no green");
});

test("the board wires it: the bout sheet waits for the chain, both views file through fileAuto at the Auto rate", () => {
  const play = read("app/story/story-play.tsx");
  assert.match(play, /sheetsOpen && decision\.kind === "bout" && !chain\.takesBout && <BoutSheet/);
  assert.match(play, /fight: \(bout, view, failed\) => onBout\(bout, view === "brief" \? "brief" : "onward", \(result\) => fileAuto\(result, "watched"\), \{ failed, foresee \}\)/);
  assert.match(play, /ready: sheetsOpen && !peek && !autoHeld && !quickBusy, onMat: boutOnMat/);
  const watch = read("app/story/story-watch.tsx");
  assert.match(watch, /receipt: watched\.receipt\(\{ skippedShare: 1 \}\)/, "Brief files an honest unwatched receipt through Story's one Auto pay rule, with no rate of its own (story-brief-receipt.test.mjs pins the pay)");
  assert.match(watch, /onward \? \{ finishLabel: "Carry on", closeAfterMs: 1400 \}/);
  assert.match(watch, /\{onward \? <StopAfterToggle \/> : null\}/, "the stop-after toggle rides in the ticker while carrying on");
});

test("a bout held on the mat goes back to its sheet (Resume, Hand back), and a launch that fails gives its bout back", () => {
  const onMat = hostChain({ on: true, view: "watch", decision: bout("fight"), ready: true, step: 12, onMat: true });
  assert.deepEqual(onMat.fights, [], "taken over and left on the mat: the chain does not take it");
  assert.equal(onMat.host.current.takesBout, false, "its sheet opens, with Resume and Hand back");

  const world = { on: true, view: "brief", decision: bout("fight"), ready: true, step: 20 };
  const chain = hostChain(world);
  assert.equal(chain.fights.length, 1);
  chain.failures[0]();
  chain.host.rerender();
  assert.equal(chain.host.current.takesBout, false, "the Brief could not run: the bout's sheet comes back, never a stranded board");
  assert.equal(chain.fights.length, 1, "and it is not launched again in a loop");
  world.step = 21;
  world.decision = { kind: "roll" };
  chain.host.rerender();
  world.step = 24;
  world.decision = bout("carbon");
  chain.host.rerender();
  assert.deepEqual(chain.fights.at(-1), { kind: "carbon", view: "brief" }, "the chain carries on from the next bout");
});

test("'Auto answers events too' is an opt-in under Auto-continue: off by default, a pressed toggle, kept in the settings", async () => {
  const { DEFAULT_SAGA_PREFS } = await import("../../app/story/story-prefs.ts");
  assert.equal(DEFAULT_SAGA_PREFS.autoEvents, false);
  const off = renderToStaticMarkup(createElement(AutoContinueBar, { view: "watch", onView: () => {}, merit: 0, events: false, onEvents: () => {} }));
  assert.match(off, /<button type="button" class="saga-ghost saga-continue-events" aria-pressed="false">Auto answers events too<\/button>/);
  const on = renderToStaticMarkup(createElement(AutoContinueBar, { view: "watch", onView: () => {}, merit: 0, events: true, onEvents: () => {} }));
  assert.match(on, /aria-pressed="true">Auto answers events too</);
  assert.match(read("app/story/story-auto-continue.css"), /\.saga-continue-events \{[^}]*grid-column: 1 \/ -1;[^}]*min-height: 44px/);
  const play = read("app/story/story-play.tsx");
  assert.match(play, /events=\{prefs\.autoEvents\} onEvents=\{\(autoEvents\) => savePrefs\(\{ \.\.\.prefs, autoEvents \}\)\}/);
  assert.match(play, /return autoChoreStep\(env, state, \{ events: prefs\.autoEvents, decides: decidesOn\(prefs\.autoPreset\) \}\) as AutoStep \| null;/);
});
