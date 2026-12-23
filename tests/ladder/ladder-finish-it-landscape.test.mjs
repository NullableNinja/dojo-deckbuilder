// "Finish it" on a sideways phone (the lead, Dec 23): in the chain's split pane the offer is one row (its line, then
// the two 44px choices, the count under them), so the reel's names and HP strip stay in view above it. Only inside the
// landscape-phone block: portrait phones, tablets and desktops keep the full offer.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../../app/ladder/ladder-chain-split.css", import.meta.url), "utf8");
const QUERY = "@media (max-width: 1099px) and (max-height: 500px) and (orientation: landscape) {";

/** The rules inside the first block opened by `query`, up to its closing brace. */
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

test("sideways, the Finish it offer sits on one row under the HP strip, with 44px choices and the count kept", () => {
  const landscape = block(css, QUERY);
  assert.match(landscape, /\.chain-split__pane \.finish-it \{ grid-template-columns: minmax\(0, 1fr\) auto;/, "the line, then the choices");
  assert.match(landscape, /\.chain-split__pane \.finish-it__choices \{ grid-template-columns: repeat\(2, auto\);/);
  assert.match(landscape, /\.chain-split__pane \.finish-it__countdown \{ grid-column: 1 \/ -1;/, "the count stays, under the row");
  assert.match(landscape, /\.chain-split__pane \.bout-reel__controls \.button \{ min-height: 44px;/, "the pane's buttons keep 44px");
  assert.doesNotMatch(landscape, /finish-it__choice \{[^}]*min-height/, "the choices keep their own 44px floor");
  const outside = css.replace(landscape, "");
  assert.doesNotMatch(outside, /\.finish-it \{ grid-template-columns: minmax\(0, 1fr\) auto;/, "only sideways");
});
