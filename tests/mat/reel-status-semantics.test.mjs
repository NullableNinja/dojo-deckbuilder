// The bout reel's status strip is a description list: each fact's label (dt) and value (dd) pair up for a screen reader
// (WCAG 1.3.1). A role on the <dl> itself replaces the list, leaving its items without a parent (axe dlitem, serious),
// so the group, its name and its tab stop sit on a wrapper and the <dl> stays plain.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../../app/mat/bout-reel-dialog.tsx", import.meta.url), "utf8");
const strip = source.slice(source.indexOf("function ReelStatusStrip("), source.indexOf("\n}\n", source.indexOf("function ReelStatusStrip(")));

test("the status strip's <dl> carries no role; a wrapping group names it and takes the tab stop", () => {
  assert.match(strip, /<dl className="reel-status__facts">/, "the list is plain");
  assert.doesNotMatch(strip, /<dl[^>]*\brole=/, "no role on the list");
  assert.match(strip, /<div ref=\{strip\} className=\{`reel-status[^`]*`\} role="group" aria-label="Bout status" tabIndex=/, "the wrapper is the named group, the scroller and the tab stop");
  assert.match(strip, /useRef<HTMLDivElement>\(null\)/);
});
