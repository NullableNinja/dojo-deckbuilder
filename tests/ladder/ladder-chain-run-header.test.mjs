// The run header on one line while auto-continue runs (owner-path pass #9): on a portrait phone or tablet the status
// strip keeps the portrait, name, HP and floor chip on one 44px row, the seven-floor strip goes (the live board under
// it shows the climb), the floor's name stays for screen readers, and the pane takes back the height the strip gave up,
// so the control bar sits exactly where it did.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../../app/ladder/ladder-chain-split.css", import.meta.url), "utf8");
const QUERY = "@media (max-width: 860px) and (orientation: portrait) {";

function block(source, query) {
  const start = source.indexOf(query);
  assert.ok(start >= 0, `no block for ${query}`);
  let depth = 0;
  for (let at = start + query.length - 1; at < source.length; at += 1) {
    if (source[at] === "{") depth += 1;
    if (source[at] === "}" && --depth === 0) return source.slice(start, at + 1);
  }
  throw new Error("unclosed block");
}

test("while the chain runs on a portrait phone, the run header is one row and its floor name is still read", () => {
  const portrait = block(css, QUERY);
  assert.match(portrait, /\.is-chain-split \.field-run-status \{ grid-template-columns: 28px minmax\(0, 1fr\) auto auto; grid-template-rows: auto;[^}]*min-height: 44px;/);
  assert.match(portrait, /\.is-chain-split \.field-run-status \.field-floor-strip \{ display: none; \}/);
  assert.match(portrait, /\.field-run-status__where \{ position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset\(50%\);/, "visually hidden, not display: none");
  assert.doesNotMatch(portrait, /field-run-status__where \{ display: none/);
});

test("the pane takes back the strip's height, so the bar does not move", () => {
  // Measured in the browser: the strip went from 89-92px to 44-48px (about 44-48px back).
  assert.match(css, /--chain-pane-h: clamp\(244px, calc\(100dvh - 517px\), 408px\);/, "phones: 562 before, 45px back (the smallest the strip gives up)");
  assert.match(css, /--chain-pane-h: clamp\(176px, calc\(100dvh - 416px\), 300px\);/, "short phones: 460 before, 44px back");
});
