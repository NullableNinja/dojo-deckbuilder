// The K.O. moment (docs/decisions/gold-stars/ko-moment.md): the finishing blow freezes longer (120 ms at 1x, scaled by
// the playback rate), the HP it took breaks off the bar as the last chip, and the stamp lands with one paper thud. It is
// the shared stage, so every reel and the pop-up have it; it adds no time; with motion off there is no freeze, chip or
// thud, just the stamp.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import "../helpers/tsx-hooks.mjs";

const React = await import("react");
const { renderToStaticMarkup } = await import("react-dom/server");
const { BoutReel } = await import("../../app/mat/bout-reel-stage.tsx");
const { BEAT_MS } = await import("../../app/mat/bout-reel.ts");
const { reelBeatMs, reelLandsAtMs } = await import("../../app/mat/reel-timing.ts");
const { HIT_STOP_MS, KO_HIT_STOP_MS, KO_SLOW, impactOf } = await import("../../app/mat/impact.ts");

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const fighter = (name) => ({ card: { catalogId: "DDB-CHR-CORE-001", name }, name, maxHp: 20 });
const strike = (damage, hpAfter) => ({ kind: "attack", round: 3, attacker: 0, damage, zone: "Mid", card: "x", reversal: false, blocked: false, hp: [12, hpAfter], at: 9 });
const finish = { kind: "finish", round: 3, winner: 0, reason: "knockout", hp: [12, 0] };
const stage = (beat, hp, extra = {}) => renderToStaticMarkup(React.createElement(BoutReel, { fighters: [fighter("A"), fighter("B")], poses: ["strike", "hit"], beat, impact: true, hp, beatKey: 3, ...extra }));

test("the finishing blow: a longer freeze divided by the playback rate, and the last chip off the loser's bar", () => {
  const ko = stage(strike(4, 0), [12, 0]);
  assert.match(ko, /class="bout-reel__stage is-hit is-finishing"/);
  assert.match(ko, new RegExp(`--hit-stop:calc\\(${KO_HIT_STOP_MS}ms / var\\(--reel-speed, 1\\)\\)`), "120 ms at 1x, 60 at 2x, 30 at 4x");
  assert.match(ko, /<s class="reel-hp-chip" style="--from:0;--chip:0.2" aria-hidden="true"><\/s>/, "the 4 HP the blow took, a fifth of the bar, breaks off from empty");
  assert.equal((ko.match(/reel-hp-chip/g) ?? []).length, 1, "on the loser's bar only");
  const hit = stage(strike(4, 6), [12, 6]);
  assert.doesNotMatch(hit, /is-finishing|reel-hp-chip/, "any other hit is a hit");
  assert.match(hit, new RegExp(`--hit-stop:calc\\(${HIT_STOP_MS}ms / var\\(--reel-speed, 1\\)\\)`), "and keeps its 70 ms freeze, scaled by speed too");
  assert.doesNotMatch(stage({ ...strike(0, 0), blocked: true }, [12, 0]), /is-finishing/, "a blocked strike never finishes");
  // Overkill: a 10-damage blow on 1 HP left breaks off the one HP it removed, not half the bar.
  assert.match(stage(strike(10, 0), [12, 0], { hpBefore: [12, 1] }), /<s class="reel-hp-chip" style="--from:0;--chip:0.05"/, "the chip is the HP the blow removed (1 of 20)");
});

test("it adds no time: the freeze and the chip fit inside the finishing beat, whose length is unchanged", () => {
  const blow = strike(4, 0);
  const beat = reelBeatMs(blow, finish, [20, 20]);
  assert.equal(beat, Math.round(BEAT_MS.attack * KO_SLOW + impactOf(4, 20).extraMs + HIT_STOP_MS), "the finishing beat is as long as before");
  const chip = Number(read("app/mat/bout-reel-dialog.css").match(/animation: reel-hp-chip calc\(\.(\d+)s/)[1]) * 10;
  assert.ok(reelLandsAtMs(blow, finish) + KO_HIT_STOP_MS + chip <= beat, "contact, freeze and chip are over before the K.O. word");
});

test("the stamp lands with one paper thud, through the guarded foley, never with motion off", () => {
  const source = read("app/mat/bout-reel-stage.tsx");
  assert.match(source, /if \(stamped && !cardMotionDisabled\(\)\) playFoley\("stamp", 0\.9, STAMP_LANDS_MS\);/);
  assert.match(source, /\}, \[stamped\]\);/, "once per stamp, not per render");
  assert.match(source, /useStampThud\(stamped && !quiet\);/, "and none from a stage out of sight");
  assert.match(read("app/mat/live-bout-dock.tsx"), /quiet=\{state\.view !== "open"\}/, "the pop-up made small is quiet");
  assert.match(stage(finish, [12, 0], { stamp: "Won" }), /class="bout-reel__stamp is-won"/, "the stamp is drawn: the thud is never the only sign");
});

test("motion off: no chip (no freeze or shake, as every reel animation is off), just the stamp", () => {
  const css = read("app/mat/bout-reel-dialog.css");
  assert.match(css, /\.bout-reel\.is-still \.reel-hp-chip, :root\[data-motion="reduced"\] \.reel-hp-chip \{ display: none; \}/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{ \.reel-hp-chip \{ display: none; \} \}/);
  assert.match(css, /\.bout-reel\.is-still :is\(\.reel-standee, \.reel-pop, [^)]*\.bout-reel__stage[^)]*\) \{ animation: none !important; transition: none !important; \}/, "the freeze is an animation delay, so it goes with the animations");
});

test("one shared piece: the reel and the pop-up both draw this stage", () => {
  assert.match(read("app/mat/bout-reel-dialog.tsx"), /import \{ BoutReel, [^}]*\} from "\.\/bout-reel-stage";/);
  assert.match(read("app/mat/live-bout-dock.tsx"), /import \{ BoutReel, [^}]*\} from "\.\/bout-reel-stage";/);
  assert.match(read("app/mat/live-bout-dock.tsx"), /import "\.\/bout-reel-dialog\.css";/, "and its stylesheet");
});
