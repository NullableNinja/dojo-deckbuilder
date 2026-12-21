// Two text contrast fixes on the phone mat, from the Accessibility lane (WCAG 1.4.3, 4.5:1 for 12px text):
// the HP numbers sit beside the bar on the strip's paper instead of a halo over the health fill, and the Proceed button's damage preview
// is no longer faded. The ratios are computed from the theme tokens, so a token change that breaks them fails here.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const globals = read("app/ui/globals.css");
const mat = read("app/mat/phone-mat.css");

/** A token's hex value in the light (`:root {`) or dark (`:root[data-theme="dark"] {`) token block. */
function token(name, theme) {
  const start = globals.indexOf(theme === "dark" ? ':root[data-theme="dark"] {' : ":root {");
  const block = globals.slice(start, globals.indexOf("}", start));
  const match = block.match(new RegExp(`${name}:\\s*(#[0-9a-f]{6})`, "i"));
  assert.ok(match, `${name} in the ${theme} tokens`);
  return match[1];
}
const luminance = (hex) => {
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => { const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };

test("the HP numbers sit beside the bar on the strip's paper, readable in both themes", () => {
  const rule = mat.match(/\.phone-mat \.pm-hp-value \{[^}]*\}/)[0];
  assert.match(rule, /color: var\(--pf-ink\)/);
  assert.match(rule, /background: transparent/, "no chip: a paper box inside the bar read as an empty track");
  assert.match(mat, /\n\.phone-mat \.pm-hud \{[^}]*background: var\(--pf-surface-raised\)/, "the strip's paper is behind the numbers");
  assert.doesNotMatch(rule, /text-shadow/, "a halo is not a background");
  for (const theme of ["light", "dark"]) {
    const ratio = contrast(token("--pf-ink", theme), token("--pf-surface-raised", theme));
    assert.ok(ratio >= 4.5, `${theme}: ink on the strip is ${ratio.toFixed(2)}:1`);
  }
});

test("the Proceed button's damage preview is not faded", () => {
  const rule = mat.match(/\.phone-mat \.pm-dock-buttons > button small \{[^}]*\}/)[0];
  assert.doesNotMatch(rule, /opacity/);
});
