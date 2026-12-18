// W1-10 (part): the Ladder reel offers the Ringside speeds and remembers this player's choice; a reel that starts at a
// remembered speed is counted at that speed (watchedBySpeed); sideways the reel fits the screen with no inner scroll.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DEFAULT_LADDER_REEL_SPEED } from "../../app/ladder/ladder-reel-speed.ts";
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

test("sideways the reel is two columns at the screen's height and never scrolls inside", () => {
  const css = read("app/mat/bout-reel-dialog.css");
  const sideways = css.slice(css.indexOf("@media (orientation: landscape) and (max-height: 500px) {\n  dialog.bout-reel[open]"));
  assert.match(sideways, /dialog\.bout-reel\[open\] \{ display: grid; grid-template-columns: minmax\(0, 1\.1fr\) minmax\(240px, 1fr\);[^}]*height: calc\(100dvh - 16px\); max-height: none; overflow: hidden; \}/);
  assert.match(sideways, /dialog\.bout-reel > \.bout-reel__stage \{ grid-column: 1; grid-row: 1 \/ -1;/);
});
