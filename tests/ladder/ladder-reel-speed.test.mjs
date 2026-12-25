// W1-10 (part): the Ladder reel offers the Ringside speeds and remembers this player's choice; a reel that starts at a
// remembered speed is counted at that speed (watchedBySpeed); sideways the reel fits the screen with no inner scroll.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DEFAULT_LADDER_REEL_SPEED, chainReelSpeed, keepChainReelSpeed } from "../../app/ladder/ladder-reel-speed.ts";
import { reelWatch } from "../../app/ladder/ladder-reel-watch.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("until the player picks one, the Ladder reel plays at 1x, the full credit for a watched reel", () => {
  assert.equal(DEFAULT_LADDER_REEL_SPEED, 1);
});

test("the Ladder reel shows the Ringside speeds, starts at the remembered one and saves a change", () => {
  const slot = read("app/ladder/ladder-reel-slot.tsx");
  assert.match(slot, /speed=\{readLadderReelSpeed\(\)\} onSpeed=\{\(speed: LadderReelSpeed\) => \{ writeLadderReelSpeed\(speed\); onPace\(speed\); \}\}/);
  assert.match(read("app/platform/save-manifest.ts"), /\.\.\.local\("setting", \["paper-fu-ladder-reel-speed-v1"\]\)/);
});

test("a reel that starts at a remembered 2x is watched at 2x, even if the player never touches the speed", () => {
  assert.match(read("app/ladder/ladder-auto-battle.ts"), /reelSeen\.current\.start\(pageIsHidden\(\)\); reelSeen\.current\.pace\(readLadderReelSpeed\(\)\);/);
  const watch = reelWatch();
  watch.start(false);
  watch.pace(2);
  watch.finish();
  assert.equal(watch.speed(), 2);
});

// B46: the split stage remounts every time the chain is sent back in after a hand-back; a speed held in its state went
// back to 2x at each one (a 4x Ladder run on Auto took 787 s instead of about 580).
test("Auto-continue's reel opens at 2x and keeps the speed picked across hand-backs", () => {
  assert.equal(chainReelSpeed(), 2);
  keepChainReelSpeed(4);
  assert.equal(chainReelSpeed(), 4);
  keepChainReelSpeed(2);
  const split = read("app/ladder/ladder-chain-split.tsx");
  assert.match(split, /useState<ReelRate>\(chainReelSpeed\);\n  const pickSpeed = \(rate: ReelRate\) => \{ keepChainReelSpeed\(rate\); setSpeed\(rate\); \};/);
  assert.doesNotMatch(split, /onSpeed=\{setSpeed\}/);
});

// The rows beside the stage can outgrow a phone held sideways (844x390: the caption ran over the payoff), so they scroll
// while the stage stays pinned at the screen's height; scripts/check/reel-finish-check.mjs proves nothing overlaps.
test("sideways the reel is two columns at the screen's height: the stage stays put while the rows beside it scroll", () => {
  const css = read("app/mat/bout-reel-dialog.css");
  const sideways = css.slice(css.indexOf("@media (orientation: landscape) and (max-height: 500px) {\n  .bout-reel:is([open], .bout-reel--inline)"));
  assert.match(sideways, /\.bout-reel:is\(\[open\], \.bout-reel--inline\) \{ display: grid; grid-template-columns: minmax\(0, 1\.1fr\) minmax\(240px, 1fr\);[^}]*height: calc\(100dvh - 16px\); max-height: none; overflow: hidden auto;/);
  assert.match(sideways, /\.bout-reel > \.bout-reel__stage \{ grid-column: 1; grid-row: 1 \/ -1; align-self: start; position: sticky; top: 0; height: var\(--reel-box-height\);/);
});

test("a watched Ladder reel files the same Clearance weight as before W1-10: no saved speed, the full ladder-watched weight", async () => {
  const { watchedSourceWeight } = await import("../../engine/economy/watched-source.mjs");
  const { watchedWeightAt } = await import("../../engine/economy/payroll.mjs");
  const { earnRules } = JSON.parse(read("content/packs.json"));
  const clearanceWeight = (source) => earnRules.clearance.weights[source] ?? 1;
  const e = { earn: earnRules, clearanceRules: earnRules.clearance, clearanceWeight, timesheetRules: earnRules.timesheet };
  e.watchedWeightAt = (speed) => watchedWeightAt(e, speed);
  const weightOf = (speed) => watchedSourceWeight(e, "ladder-watched", speed) ?? clearanceWeight("ladder-watched");
  // Before: the watch started at 1x (fastest = 1). After: it hears the remembered speed, which defaults to 1x.
  const before = reelWatch(); before.start(false); before.finish();
  const after = reelWatch(); after.start(false); after.pace(DEFAULT_LADDER_REEL_SPEED); after.finish();
  assert.equal(after.speed(), before.speed());
  assert.equal(weightOf(after.speed()), weightOf(before.speed()));
  assert.equal(weightOf(after.speed()), earnRules.clearance.weights["ladder-watched"]);
});

test("a run of blocks says so in the caption; the beats and their timing are untouched", async () => {
  const { blockedRun, captionFor } = await import("../../app/mat/bout-reel.ts");
  const strike = (attacker, blocked) => ({ kind: "attack", round: 1, attacker, damage: 0, zone: "High", card: "x", reversal: false, blocked, hp: [10, 10], at: 0 });
  const beats = [strike(0, true), strike(0, true), strike(0, true), strike(1, true), strike(0, false)];
  assert.deepEqual(beats.map((_, index) => blockedRun(beats, index)), [1, 2, 3, 1, 0]);
  const fighters = [{ name: "Auntie", maxHp: 25 }, { name: "Dummy", maxHp: 14 }];
  assert.equal(captionFor(beats[0], fighters, () => "Jab"), "Auntie tries Jab. Dummy blocks it.");
  assert.equal(captionFor(beats[2], fighters, () => "Jab", 3), "Auntie tries Jab. Dummy blocks it again (×3).");
  assert.match(read("app/mat/bout-reel-dialog.tsx"), /captionFor\(beat, fighters, cardName, blockedRun\(beats, index\)\)/);
});
