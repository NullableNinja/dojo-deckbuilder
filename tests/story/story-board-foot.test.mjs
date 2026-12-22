// APP-FEEL #1: the Story board is already one fixed screen between the bars, so its page keeps no PLAY-overhang room below it.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../../app/story/story.css", import.meta.url), "utf8");

test("the Story board's page foot is the bar alone: no stray scroll under a screen that does not scroll", () => {
  assert.match(css, /\.site-frame:has\(\.saga-page\.is-board > \.saga-screen:not\(\.is-receipt\)\) \{ padding-bottom: calc\(var\(--pf-thumb-bar-space, 0px\) \+ var\(--pf-dock-space, 0px\)\); \}/);
});

test("the board still fills exactly the room between the bars", () => {
  assert.match(css, /\.saga-page\.is-board \.saga-screen \{ height: calc\(100dvh - var\(--saga-chrome-top\) - var\(--saga-chrome-bottom\)\); padding-top: 0; \}/);
});
