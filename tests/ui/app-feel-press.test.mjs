// App feel #5 (mobile app-feel audit): a tap answers with one shared pressed state and never leaves a hover style
// stuck on. Every :hover rule off the mat sits inside @media (hover: hover) (or a touch-only undo block); the mat
// (app/mat) keeps its own touch rules.
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

const read = (path) => readFileSync(path, "utf8");
const cssFiles = (dir) => readdirSync(dir).flatMap((name) => {
  const path = join(dir, name);
  return statSync(path).isDirectory() ? (path === join("app", "mat") ? [] : cssFiles(path)) : path.endsWith(".css") ? [path] : [];
});

/** The selectors of every rule, with the at-rule preludes around it (comments and strings removed first). */
function rules(css) {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, "").replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/g, '""');
  const found = [], stack = [];
  let start = 0;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (char === "{") {
      const prelude = text.slice(start, index).trim();
      const isAt = prelude.startsWith("@");
      if (!isAt) found.push({ selector: prelude, within: [...stack] });
      stack.push(isAt ? prelude : "");
      start = index + 1;
    } else if (char === "}") { stack.pop(); start = index + 1; }
    else if (char === ";") start = index + 1;
  }
  return found;
}

test("no :hover rule off the mat applies on a touch screen", () => {
  const stuck = [];
  for (const file of cssFiles("app")) {
    for (const { selector, within } of rules(read(file))) {
      if (!selector.includes(":hover") || within.some((at) => /@keyframes/.test(at))) continue;
      if (!within.some((at) => /\((any-)?hover:\s*hover\)|hover:\s*none|pointer:\s*coarse/.test(at))) stuck.push(`${file}: ${selector}`);
    }
  }
  assert.deepEqual(stuck, []);
});

test("one shared pressed state, no tap flash, motion-aware, never on the mat", () => {
  const css = read("app/ui/globals.css");
  assert.match(css, /html \{ -webkit-tap-highlight-color: transparent; \}/);
  const utilities = css.slice(css.indexOf("@layer utilities {"));
  assert.match(utilities, /:is\(button, a\.button, \.button, \[role="tab"\], \[role="option"\], summary\):not\(:disabled, \[aria-disabled="true"\], \.bout-fight, \.shell-tab--play, \.playtest-shell \*\):active \{ translate: 1px 2px; box-shadow: none; transition: translate 80ms ease-out, box-shadow 80ms ease-out; \}/);
  assert.match(utilities, /@media \(prefers-reduced-motion: reduce\) \{\s*:is\([^)]*\):active \{ transition: none; \}/);
  assert.match(utilities, /:root\[data-motion="reduced"\] :is\([^)]*\):active \{ transition: none; \}/);
  assert.doesNotMatch(css, /:focus-visible[^{]*\{[^}]*outline: none/, "keyboard focus rings stay");
});
