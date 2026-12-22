// App feel, first pass (mobile app-feel audit #2, #6, #7, #8): the shell behaves like an installed app on a phone.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(path, "utf8");
const reset = () => { const css = read("app/ui/globals.css"); const at = css.indexOf("@layer reset {"); return css.slice(at, css.indexOf("\n}", at)); };

test("no pull-to-refresh or rubber-band on the shell, and no double-tap zoom", () => {
  assert.match(reset(), /html, body \{ overscroll-behavior-y: none; \}/);
  assert.match(reset(), /html \{ touch-action: manipulation; \}/);
});

test("a long press on a control never selects its label or opens the callout; card faces stay selectable", () => {
  const css = reset();
  assert.match(css, /:is\(\.shell-top, \.shell-bar, button, \[role="tab"\], a\.button, \.button\) \{ -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; \}/);
  assert.match(css, /:is\(button, \[role="tab"\], a\) img \{ -webkit-touch-callout: none; \}/);
  assert.match(css, /\.pf-face \{ -webkit-user-select: text; user-select: text; \}/);
  assert.doesNotMatch(css, /(^|[\s,{])(p|body|main|article)\s*\{[^}]*user-select: none/, "prose keeps text selection");
});

test("the installed app turns freely and marks itself for standalone-only styles", () => {
  assert.ok(!("orientation" in JSON.parse(read("public/manifest.webmanifest"))), "no orientation lock: the sideways layouts reach the installed app");
  assert.match(read("index.html"), /root\.dataset\.display = matchMedia\("\(display-mode: standalone\)"\)\.matches \|\| navigator\.standalone === true \? "standalone" : "browser";/);
});

test("a live match has no PLAY stamp to clear", () => {
  assert.match(read("app/shell/shell.css"), /:root:has\(\.site-frame--match\) \{[^}]*--pf-fab-rise: 0px; --pf-fab-overhang: 0px;/);
});
