// W2-19 (docs/design/design-study-2026-12.md): the hand's "Inspect" tab is a 44px target on a tablet too. Its hit area
// grows upward only (never over the card face): 18px, or more when the tab itself is short. A 25px tab at the tablet's
// zoom measured 39-43px with the fixed 18px; with top: min(-18px, calc(100% - 44px)) it measures 44-45px.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../../app/mat/match-hand.css", import.meta.url), "utf8");

test("the Inspect tab's hit area reaches 44px whatever the tab's height, growing upward only", () => {
  const pad = /\.qd-hand-card-inspect::after \{([^}]*)\}/.exec(css)?.[1] ?? "";
  assert.match(pad, /inset: auto -6px 0 -6px;/, "flush with the tab's bottom edge: it never covers the card face");
  assert.match(pad, /top: min\(-18px, calc\(100% - 44px\)\);/);
  // The arithmetic: a tab of h px gets h + max(18, 44 - h) >= 44.
  for (const height of [22, 24, 25, 26, 30, 44]) assert.ok(height + Math.max(18, 44 - height) >= 44, `${height}px tab`);
});
