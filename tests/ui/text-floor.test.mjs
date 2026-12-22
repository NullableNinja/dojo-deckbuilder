// Readable text off the game mat never drops under 12px (mobile re-score #8). Home, Play, Case Files and Story size
// their smallest labels from one token, --pf-text-floor (app/ui/globals.css). Card faces are drawn to scale and the
// mat (app/mat) has its own HUD rules, so neither is pinned here.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(path, "utf8");
const FILES = ["app/home/home-strip.css", "app/home/home-folder.css", "app/home/office-pool.css", "app/play/play-phone.css", "app/play/play-setup-steps.css", "app/play/boss-run-brief.css", "app/play/cases.css", "app/story/story.css"];

test("one token sets the 12px text floor", () => {
  assert.match(read("app/ui/globals.css"), /--pf-text-floor: 12px;/);
});

test("Home, Play, Case Files and Story keep their text at or above the floor", () => {
  for (const file of FILES) {
    const css = read(file).replace(/\/\*[\s\S]*?\*\//g, "");
    for (const declaration of css.match(/\bfont(-size)?\s*:[^;}]*/g) ?? []) {
      for (const [, size] of declaration.matchAll(/(?<![\d.])(\d+(?:\.\d+)?)px/g)) {
        if (declaration.startsWith("font:") && !new RegExp(`${size}px\\s*(/|var\\(|[a-z"'])`).test(declaration)) continue;
        assert.ok(Number(size) >= 12, `${file}: ${declaration.trim()}`);
      }
    }
  }
});
