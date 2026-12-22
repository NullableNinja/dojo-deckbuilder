// Mid-bout readability at speed (docs/decisions/gold-stars/reel-readability.md): at 4x a damage number was gone before it
// could be read. It now stays on stage for a floor after it lands (overlapping the next beat, never delaying it), plays
// faster at speed but never shorter than its own floor, and the ordinary hit-stop scales with speed. No beat gets longer.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import "../helpers/tsx-hooks.mjs";

const React = await import("react");
const { renderToStaticMarkup } = await import("react-dom/server");
const { BoutReel } = await import("../../app/mat/bout-reel-stage.tsx");
const { HIT_STOP_MS, POP_KEPT_MS, POP_SHORTEST_MS, impactOf } = await import("../../app/mat/impact.ts");
const { reelBeatMs } = await import("../../app/mat/reel-timing.ts");
const { BEAT_MS } = await import("../../app/mat/bout-reel.ts");

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const fighter = (name) => ({ card: { catalogId: "DDB-CHR-CORE-001", name }, name, maxHp: 20 });
const strike = { kind: "attack", round: 2, attacker: 0, damage: 3, zone: "Mid", card: "x", reversal: false, blocked: false, hp: [20, 14], at: 5 };

/** The share of the pop's run it is readable (opacity 0.6 or more), from its keyframes. */
function readableShare(css) {
  const frames = css.match(/@keyframes reel-pop \{([^\n]*)\}/)[1];
  const stops = [...frames.matchAll(/(\d+)% \{ opacity: ([\d.]+)/g)].map(([, at, opacity]) => [Number(at) / 100, Number(opacity)]);
  const fadeIn = stops.find(([, opacity]) => opacity >= 1)[0] * 0.6; // linear 0 -> 1 over the first stop
  const fadeOutFrom = stops.filter(([, opacity]) => opacity >= 1).at(-1)[0];
  return 1 - fadeIn - (1 - fadeOutFrom) * 0.4;
}

test("a damage number is readable for 180 ms or more at 4x: its floor, its readable share and its time on stage", () => {
  const css = read("app/mat/bout-reel-dialog.css");
  assert.ok(POP_SHORTEST_MS * readableShare(css) >= 180, `${POP_SHORTEST_MS} ms × ${readableShare(css).toFixed(2)} readable`);
  assert.ok(POP_KEPT_MS >= POP_SHORTEST_MS + HIT_STOP_MS, "it stays on stage for the whole of its pop, freeze included");
  assert.match(css, /\.bout-reel \.reel-pop \{ animation-duration: max\(calc\(\.9s \/ var\(--reel-speed, 1\)\), var\(--pop-shortest, \.42s\)\); \}/);
  assert.match(read("app/mat/live-bout.css"), /\.live-bout \.reel-pop \{ animation-duration: max\(calc\(\.9s \/ var\(--reel-speed, 1\)\), var\(--pop-shortest, \.42s\)\); \}/, "in the pop-up too");
});

test("the number stays past the next beat without holding it up, and the beats are as long as before", () => {
  const source = read("app/mat/bout-reel-stage.tsx");
  assert.match(source, /timers\.current\.push\(window\.setTimeout\(\(\) => setKept\(\(now\) => now\.filter\(\(entry\) => entry\.key !== pop\.key\)\), POP_KEPT_MS\)\);/, "each number is kept for its own floor");
  assert.match(source, /"--pop-lift": pops\.length - 1 - index/, "two at once on one fighter: the older is lifted");
  assert.match(read("app/mat/bout-reel-dialog.css"), /\.reel-pop \{ margin-top: calc\(var\(--pop-lift, 0\) \* -1\.6em\); \}/, "above the newer, never over it");
  assert.equal(reelBeatMs(strike, undefined, [20, 20]), BEAT_MS.attack + impactOf(3, 20).extraMs + HIT_STOP_MS, "no beat waits for the number");
  const markup = renderToStaticMarkup(React.createElement(BoutReel, { fighters: [fighter("A"), fighter("B")], poses: ["strike", "hit"], beat: strike, impact: true, hp: [20, 14], beatKey: 5 }));
  assert.match(markup, /<span class="reel-pop" style="--pop-scale:[\d.]+;--pop-lift:0" aria-hidden="true">−3<\/span>/, "the newest sits in place");
  assert.match(markup, /--hit-stop:calc\(70ms \/ var\(--reel-speed, 1\)\)/, "the ordinary freeze scales with speed");
  assert.match(markup, /--pop-shortest:420ms/);
});

test("reduced motion: the number is drawn still, for the same floor", () => {
  const css = read("app/mat/bout-reel-dialog.css");
  assert.match(css, /\.bout-reel\.is-still :is\(\.reel-standee, \.reel-pop,/, "no pop animation with motion off");
  assert.match(css, /\.bout-reel\.is-still \.reel-pop \{ transform: translateX\(-50%\) rotate\(-4deg\); \}/, "drawn in place");
});
