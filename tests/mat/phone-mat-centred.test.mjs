// The phone mat stays centred (side finding of the mat-clunky brief): the hand fan's outer cards reach past the screen's
// edge, and a box with overflow: hidden can still be scrolled, so tapping a card slid the whole mat 28px left of centre
// (logo and "ROUND 1" cut at the left edge, an empty strip on the right). The phone shell clips instead: it can't scroll.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("the phone shell clips its overflow, so nothing can scroll the mat sideways", () => {
  const css = readFileSync(new URL("../../app/mat/phone-mat.css", import.meta.url), "utf8");
  const shell = css.slice(css.indexOf(".playtest-shell.playtest-shell--live.mat-v3.phone-shell {"), css.indexOf("}", css.indexOf(".playtest-shell.playtest-shell--live.mat-v3.phone-shell {")));
  assert.match(shell, /overflow: clip;/);
  assert.doesNotMatch(shell, /overflow: hidden/);
});
