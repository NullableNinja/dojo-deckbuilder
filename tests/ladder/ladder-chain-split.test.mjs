// The Ladder's auto-continue split stage (docs/briefs/ladder-auto-continue-board.md): the board stays on screen while
// Standing Orders play, the bout reel plays inline under it, and the cleared bouts carry pay stamps. These pin the
// stamps (pure, from the orders log), that the board is never hidden or folded while the chain runs, that the chain's
// reel is the inline host with no ticker inside it, and that the split's motion lives only outside reduced motion.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { newRun } from "../../app/ladder/ladder-run.ts";
import { chainStamps, stampWords } from "../../app/ladder/ladder-chain-stamps.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const strip = (css) => css.replace(/\/\*[\s\S]*?\*\//g, "");
const FIGHTER = "DDB-CHR-CORE-001";
// Floor 1's plan on this seed: bouts at stops 0 and 3, the floor boss at 6; floor 2's floor path starts at stop 17.
const run = (stop, orderLog, status = "active") => ({ ...newRun(FIGHTER, 77, "2026-12-11T08:00:00Z"), stop, status, orderLog });
const fight = (stop, won, extra = {}) => ({ stop, place: stop + 1, where: "Floor 1", kind: "fight", text: "x", won, merit: won ? 11 : 4, ...extra });

test("a paid bout gets a brass +N, the newest at full size and older ones as a seal", () => {
  const stamps = chainStamps(run(4, [fight(0, true, { merit: 9 }), { stop: 1, kind: "choose", text: "y" }, fight(3, true)]));
  assert.deepEqual(stamps[0], { kind: "paid", merit: 9, spare: false, recent: false });
  assert.deepEqual(stamps[3], { kind: "paid", merit: 11, spare: false, recent: true });
  assert.equal(stamps[1], undefined, "only bouts are stamped");
});

test("Keep going unpaid stamps Unpaid; a bout that paid nothing (no career) gets no stamp", () => {
  assert.deepEqual(chainStamps(run(4, [fight(3, true, { unpaid: true, merit: 0 })]))[3], { kind: "unpaid", spare: false, recent: true });
  assert.equal(chainStamps(run(4, [fight(3, true, { merit: null })]))[3], undefined);
});

test("a lost bout the run still stands on spent the Spare Uniform; a win after it keeps the torn mark", () => {
  assert.deepEqual(chainStamps(run(3, [fight(3, false)]))[3], { kind: "spare", spare: true, recent: true });
  assert.deepEqual(chainStamps(run(4, [fight(3, false), fight(3, true)]))[3], { kind: "paid", merit: 11, spare: true, recent: true });
  assert.deepEqual(chainStamps(run(3, [fight(3, false)], "lost"))[3], { kind: "lost", spare: false, recent: true }, "a run that ended there lost it");
});

test("a floor change leaves the old floor's stamps behind", () => {
  assert.deepEqual(chainStamps(run(17, [fight(0, true), fight(3, true)])), {});
});

test("each stamp is in the node's screen-reader words", () => {
  assert.equal(stampWords({ kind: "paid", merit: 11, spare: false, recent: true }), ", won, 11 Merit");
  assert.equal(stampWords({ kind: "paid", merit: 11, spare: true, recent: true }), ", won, 11 Merit, Spare Uniform used");
  assert.equal(stampWords({ kind: "lost", spare: false, recent: true }), ", lost");
  assert.equal(stampWords({ kind: "unpaid", spare: false, recent: true }), ", won, unpaid");
  assert.equal(stampWords({ kind: "spare", spare: true, recent: true }), ", lost, Spare Uniform used");
  assert.equal(stampWords(undefined), "");
});

test("the board is never hidden or folded while the chain runs, at any width", () => {
  assert.doesNotMatch(strip(read("app/ladder/ladder.css")), /chain-ticker\)[^{]*\{[^}]*display: none/, "the phone rule that hid the map is gone");
  const floor = read("app/ladder/ladder-floor-map.tsx");
  assert.match(floor, /const foldMap = active && !running && /, "no fold while running");
  assert.match(floor, /<LadderMap run=\{run\} portrait=\{portrait\} live=\{running\} \/>/);
  const view = read("app/ladder/ladder-run-view.tsx");
  assert.match(view, /className=\{`field-board\$\{chain\.running \? " is-chain-split" : ""\}`\}/);
  assert.match(view, /<FloorMap run=\{run\} compact=\{compact\} running=\{chain\.running\} \/>/);
  assert.match(view, /\{chain\.running && <ChainSplit run=\{run\} chain=\{chain\} \/>\}/);
  assert.match(strip(read("app/ladder/ladder-chain-split.css")), /\.field-page--run \.is-chain-split \.ladder-map:not\(:has\(\.ladder-path\)\) \{ display: block; \}/, "a half floor's map shows too");
});

test("the chain's reel plays inline (no modal), without a ticker inside it, and still files when it closes", () => {
  const slot = read("app/ladder/ladder-reel-slot.tsx");
  const chainReel = slot.slice(slot.indexOf("export function ChainReel"), slot.indexOf("export function BoutReel"));
  assert.match(chainReel, /<BoutReelDialog host="inline" /);
  assert.match(chainReel, /onClose=\{chain\.reelDone\} onTakeOver=\{chain\.takeOver\}/);
  assert.doesNotMatch(chainReel, /ticker=/);
  assert.doesNotMatch(slot.slice(slot.indexOf("export function BoutReel")), /host=/, "the hand-started reel stays a pop-up");
});

test("the control bar is one group holding the ticker ref, with Stop, the hand-back switch and the log", () => {
  const split = read("app/ladder/ladder-chain-split.tsx");
  assert.match(split, /<div className="chain-split__bar" role="group" aria-label="Auto-continue controls" ref=\{chain\.ticker\} tabIndex=\{-1\}>/);
  assert.match(split, /onClick=\{chain\.stopNow\}>Stop</);
  assert.match(split, /aria-pressed=\{chain\.handBack\} onClick=\{chain\.toggleHandBack\}>[\s\S]{0,300}Fight the next bout myself</);
  assert.match(split, /<LogDrawer entries=\{chain\.reel \? logBeforeReel\(log\) : log\} onEditOrders=\{chain\.editOrders\} \/>/, "the log never tells a bout before its reel does");
  assert.match(split, /aria-disabled="true">Take over</, "between bouts Take over keeps its slot, unavailable");
  assert.doesNotMatch(split, /aria-label=\{`/, "no aria-label on a non-interactive wrapper");
});

test("the split's motion runs only outside reduced motion; tokens only, no green, 44px targets", () => {
  const css = strip(read("app/ladder/ladder-chain-split.css"));
  const outside = css.replace(/@media \(prefers-reduced-motion: no-preference\) \{[\s\S]*?\n\}\n/, "");
  assert.doesNotMatch(outside, /animation:/, "every animation is inside the no-preference guard");
  assert.match(css, /:root:not\(\[data-motion="reduced"\]\) \.ladder-live-ring \{ animation: chain-live-ring/);
  assert.match(css, /@keyframes chain-live-ring \{ 50% \{ opacity: \.25; \} \}/, "the endless pulse is opacity only (compositor)");
  assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b|rgb\(|green/i);
  assert.match(css, /\.chain-split__bar \.button \{ min-height: 48px; \}/);
  assert.match(css, /\.chain-split__log > summary \{[^}]*min-height: 48px/);
  assert.match(read("app/ladder/ladder-map.tsx"), /behavior: live && !prefersReducedMotion\(\) \? "smooth" : "auto"/, "the path follows instantly under reduced motion");
});

test("short portrait phones: one 44px bar row with a short 'Me next' label; the button's name stays the whole phrase", () => {
  const split = read("app/ladder/ladder-chain-split.tsx");
  assert.match(split, /<span className="chain-split__long">Fight the next bout myself<\/span><span className="chain-split__short" aria-hidden="true">Me next<\/span>/);
  const css = strip(read("app/ladder/ladder-chain-split.css"));
  const short = css.slice(css.indexOf("@media (max-width: 440px) and (max-height: 660px) and (orientation: portrait)"));
  assert.match(short, /\.is-chain-split \.chain-split__long \{ display: none; \}/);
  assert.match(short, /\.is-chain-split \.chain-split__short \{ display: inline; \}/);
  assert.match(short, /\.is-chain-split \.chain-split__bar \.button, \.is-chain-split \.chain-split__log > summary \{ min-height: 44px; \}/);
  assert.match(short, /\.is-chain-split \.chain-split__pane \.bout-reel--inline > \.bout-reel__caption \{ position: absolute;[^}]*clip-path: inset\(50%\)/, "the caption is hidden on screen, still read aloud");
  assert.match(css, /^\.chain-split__short \{ display: none; \}/m, "elsewhere the full label shows");
});
