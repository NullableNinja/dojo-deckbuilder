// The Incident Report folder's tab (W1-09) sits above the folder in room the folder reserves with one token, so the
// later headline rule can't shrink that room and let the tab overlap the sentence above it.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const css = readFileSync(new URL("../../app/result/match-result.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const rulesFor = (selector) => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, head]) => head.split(",").some((part) => part.trim() === selector)).map(([, , body]) => body);

test("match-result.css keeps its components in one layer block", () => {
  assert.equal(css.match(/@layer components\s*\{/g)?.length, 1);
});

test("the folder tab's position and height come from the tab-height token", () => {
  assert.match(css, /--mr-folder-tab-h:\s*24px/);
  const tab = rulesFor(".mr-folder-tab").join(" ");
  assert.match(tab, /top:\s*calc\(-1 \* var\(--mr-folder-tab-h\)\)/);
  assert.match(tab, /height:\s*var\(--mr-folder-tab-h\)/);
});

test("from 900px up, the folder and headline-takeaway margins reserve the tab's room through the token (the phone chip's 8px has no tab)", () => {
  const margins = [...rulesFor(".mr-folder"), ...rulesFor(".mr-headline .mr-headline-takeaway")].flatMap((body) => body.match(/margin-top:[^;]+/g) ?? []);
  assert.ok(margins.length >= 2);
  for (const margin of margins) assert.match(margin, /var\(--mr-folder-tab-h\)/, margin);
});
