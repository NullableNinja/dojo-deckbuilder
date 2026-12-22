// The page holds still behind an overlay (app/shell/still-behind-overlay.ts): the site frame is marked covered while an
// overlay holds the shell, unmarked when it lets go, and the stylesheet pauses the paper-line drift on that mark.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { markCoveredFrame } from "../../app/shell/still-behind-overlay.ts";

function frame() {
  const classes = new Set();
  return { classList: { toggle: (name, on) => { if (on) classes.add(name); else classes.delete(name); return on; }, remove: (name) => classes.delete(name) }, classes };
}

test("the frame is covered exactly while an overlay holds the shell, and clean once unwatched", () => {
  let held = false;
  const listeners = new Set();
  const subscribe = (listener) => { listeners.add(listener); return () => listeners.delete(listener); };
  const notify = () => listeners.forEach((listener) => listener());
  const site = frame();
  const stop = markCoveredFrame(site, () => held, subscribe);
  assert.equal(site.classes.has("site-frame--covered"), false);
  held = true; notify();
  assert.equal(site.classes.has("site-frame--covered"), true, "a reel or sheet opened over the page");
  held = false; notify();
  assert.equal(site.classes.has("site-frame--covered"), false, "it closed");
  held = true; notify();
  stop();
  assert.equal(site.classes.has("site-frame--covered"), false, "unwatching leaves no mark behind");
  assert.equal(listeners.size, 0);
});

test("the stylesheet pauses the drift on a covered frame (where it is, so nothing jumps)", () => {
  const css = readFileSync(new URL("../../app/ui/globals.css", import.meta.url), "utf8");
  assert.match(css, /\.site-frame--covered::before \{ animation-play-state: paused; \}/);
});
