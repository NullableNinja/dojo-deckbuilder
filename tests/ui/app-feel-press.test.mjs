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

test("one shared pressed state, no tap flash, still under reduced motion, never on the mat", () => {
  const css = read("app/ui/globals.css");
  assert.match(css, /html \{ -webkit-tap-highlight-color: transparent; \}/);
  const utilities = css.slice(css.indexOf("@layer utilities {"));
  const skip = String.raw`:not\(:disabled, \[aria-disabled="true"\], \.bout-fight, \.shell-tab--play, \.agent-card-quick button, \.fighter-pick-chip, \.interactive-paper, \.paper-stack, \.pf-mode-card, \.phone-mat \*, \.playtest-shell:not\(\.playtest-shell--setup\) \*\)`;
  assert.match(utilities, new RegExp(String.raw`\n  :is\(button, a\.button, \.button, \.mobile-dojo-tile, \[role="tab"\], \[role="option"\], summary\)${skip}:active \{ box-shadow: none; \}`), "the shadow flattens everywhere, own-press controls, paper stacks and the mat aside; Home's mode tiles (links drawn as paper) press like paper");
  assert.match(utilities, new RegExp(String.raw`@media \(prefers-reduced-motion: no-preference\) \{\s*:root:not\(\[data-motion="reduced"\]\) :is\(button, a\.button, \.button, \.mobile-dojo-tile, \[role="tab"\], \[role="option"\], summary\)${skip}:active \{ translate: 1px 2px; transition: translate 80ms ease-out, box-shadow 80ms ease-out; \}`), "it moves only where motion is welcome");
  assert.doesNotMatch(css, /:focus-visible[^{]*\{[^}]*outline: none/, "keyboard focus rings stay");
});

test("the Desk search's keyboard-selected option is marked on touch screens too (combobox)", () => {
  const shell = read("app/shell/shell.css");
  assert.match(shell, /\n  \.desk-result-group \[role="option"\]\.is-selected \{ background: var\(--pf-surface\); box-shadow: inset 4px 0 0 var\(--pf-blue\); \}/);
  assert.match(shell, /@media \(hover: hover\) \{ \.desk-result-group \[role="option"\]:hover \{/);
  for (const file of cssFiles("app")) assert.doesNotMatch(read(file), /@media \(hover: hover\) \{[^{}]*:is\([^)]*:hover[^)]*,[^{}]*\{/, `${file}: a state other than hover moved into the hover query`);
});
