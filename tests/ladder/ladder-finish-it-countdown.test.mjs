// Finish it during Auto-continue (lead, Dec 22, from the iPhone smoke): an offer nobody answers no longer waits forever.
// In the chain it counts down 10 seconds as plain text, then lets the bout play; any tap, key or focus on the prompt
// stops the count; screen readers hear it once in the offer's status. By hand it waits, as before. A Standing Orders
// switch turns the count off. And in the chain's pane the two choices are always whole.
import "../equivalence/base-roster-pin.mjs"; // first: pins the roster before any app module copies it
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import "../helpers/tsx-hooks.mjs";
import { hostHook, fakeTimers } from "../helpers/hook-host.mjs";

const { setSaveBackend } = await import("../../app/platform/save-store.ts");
const memory = () => { const data = new Map(); return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)), removeItem: (key) => data.delete(key), key: (index) => [...data.keys()][index] ?? null, get length() { return data.size; } }; };
const local = memory();
setSaveBackend("local", () => local);

const { autoBattle } = await import("../../app/ladder/ladder-bout.ts");
const { newRun } = await import("../../app/ladder/ladder-run.ts");
const { withEdition } = await import("../../app/play/editions.ts");
const { useFinishPrompt, LET_PLAY_SECONDS, letPlayUnansweredOn, FinishPromptsOption } = await import("../../app/ladder/ladder-finish-it.tsx");
const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

const TABLE = withEdition({ tempo: true, locations: false, balancedMarket: true, houseRules: [] }, "second-printing");
let reel = null;
for (let seed = 1; seed <= 12 && !reel; seed += 1) {
  const bout = autoBattle(newRun("DDB-CHR-CORE-001", seed, "2026-12-01T08:00:00Z"), { table: TABLE, style: "balanced", names: String, finishChance: true });
  if (bout.reel.finish) reel = bout.reel;
}

/** The offer as a host shows it: the prompt element the reel pauses on, in or out of the chain. */
const promptFor = (inChain) => hostHook(() => useFinishPrompt(reel, { finish: () => {}, inChain })).current.between;

/** Renders the prompt element's own component with fake timers and no DOM (its focus and scroll need a real page). */
function renderPrompt(element, timers) {
  globalThis.document = { activeElement: null };
  const real = { set: globalThis.setTimeout, clear: globalThis.clearTimeout };
  globalThis.setTimeout = timers.setTimeout; globalThis.clearTimeout = timers.clearTimeout;
  const host = hostHook(() => element.type(element.props));
  host.rerender();
  return { host, restore: () => { globalThis.setTimeout = real.set; globalThis.clearTimeout = real.clear; delete globalThis.document; } };
}
/** The countdown line's text, or null when the prompt shows none. */
const countdownText = (tree) => {
  const found = [tree].flat(Infinity).flatMap(function walk(node) { return !node || typeof node !== "object" ? [] : [node, ...[node.props?.children].flat(Infinity).flatMap(walk)]; })
    .find((node) => node.props?.className === "finish-it__countdown");
  return found ? [found.props.children].flat().join("") : null;
};

test("in the chain an unanswered offer counts down 10 seconds and lets the bout play; by hand it waits", () => {
  assert.ok(reel, "a reel with a finish chance");
  assert.equal(LET_PLAY_SECONDS, 10);
  assert.equal(letPlayUnansweredOn(), true, "on until turned off");
  assert.equal(promptFor(false).props.countdown, null, "by hand: no countdown, as before");
  const chain = promptFor(true);
  assert.equal(chain.props.countdown, 10);
  let letPlay = 0;
  const timers = fakeTimers();
  const { host, restore } = renderPrompt({ ...chain, props: { ...chain.props, onLetItPlay: () => { letPlay += 1; } } }, timers);
  try {
    assert.equal(countdownText(host.current), "Letting it play in 10…");
    for (let second = 9; second >= 1; second -= 1) { timers.fire(); host.rerender(); assert.equal(countdownText(host.current), `Letting it play in ${second}…`); }
    assert.equal(letPlay, 0, "not before the count runs out");
    timers.fire(); host.rerender();
    assert.equal(letPlay, 1, "then it lets the bout play, once");
  } finally { restore(); }
});

test("any tap, key or focus on the prompt stops the count for good", () => {
  for (const touch of ["onPointerDown", "onKeyDown", "onFocus"]) {
    const chain = promptFor(true);
    let letPlay = 0;
    const timers = fakeTimers();
    const { host, restore } = renderPrompt({ ...chain, props: { ...chain.props, onLetItPlay: () => { letPlay += 1; } } }, timers);
    try {
      timers.fire(); host.rerender();
      host.current.props[touch]();
      host.rerender();
      assert.equal(countdownText(host.current), null, `${touch}: the count is gone`);
      for (let tick = 0; tick < 15; tick += 1) { timers.fire(); host.rerender(); }
      assert.equal(letPlay, 0, `${touch}: the offer waits for a choice`);
    } finally { restore(); }
  }
});

test("said once, politely; the ticking number is hidden from screen readers; a Standing Orders switch turns it off", () => {
  const prompt = read("app/ladder/ladder-finish-it.tsx").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.match(prompt, /`Knockout on the table\. Finish it\? Letting it play in \$\{countdown\} seconds unless you choose\.`/);
  assert.match(prompt, /<p className="finish-it__countdown" aria-hidden="true">Letting it play in \{left\}…<\/p>/);
  assert.match(prompt, /countdown=\{inChain && letPlayUnansweredOn\(\) \? LET_PLAY_SECONDS : null\}/);
  assert.match(prompt, /<b>Let it play if I don't answer<\/b>/);
  assert.equal(typeof FinishPromptsOption, "function");
  assert.doesNotMatch(read("app/ladder/ladder-finish-it.css").replace(/\/\*[\s\S]*?\*\//g, "").match(/\.finish-it__countdown \{[^}]*\}/)[0], /animation|transition/, "plain text, nothing moves");
});

test("in the chain's pane the two choices are always whole: the repeated caption and the note go to screen readers", () => {
  const css = read("app/ladder/ladder-chain-split.css").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.match(css, /\.chain-split__pane \.bout-reel--inline:has\(\.finish-it\) \{ overflow-y: auto; overscroll-behavior: contain; \}/);
  assert.match(css, /\.chain-split__pane \.bout-reel--inline:has\(\.finish-it\) > \.bout-reel__caption, \.chain-split__pane \.finish-it__note \{ position: absolute; width: 1px; height: 1px;[^}]*clip-path: inset\(50%\);/);
  assert.match(read("app/ladder/ladder-finish-it.tsx"), /querySelector\("\.finish-it__choices"\)\?\.scrollIntoView\(\{ block: "nearest" \}\)/, "and they come into view");
});
