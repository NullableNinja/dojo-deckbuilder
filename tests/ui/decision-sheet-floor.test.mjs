// The mat's decision sheet (app/mat/choice-dialog.css) and the Combo offer that wears it (app/mat/combo-offer-sheet.css)
// set no text under the 12px floor (--pf-text-floor). Every rule of the sheet in those files is scanned (any selector
// naming .qd-choice or .combo-offer-sheet), not a list of selectors, so a new small label fails here instead of slipping in.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const FLOOR = 12;
const FILES = ["app/mat/choice-dialog.css", "app/mat/combo-offer-sheet.css"];
/** The sheet's own rules; choice-dialog.css also styles the live mat's fighter loadout, which is not the sheet. */
const IN_SHEET = /\.(?:qd-choice|combo-offer-sheet)/;

/** Every font size a declaration sets, in px: a px length, or the smallest end of a clamp() or min(). */
function sizesIn(value) {
  if (/var\(--pf-text-floor\)/.test(value)) return [FLOOR];
  const clamp = /(?:clamp|min)\(\s*([\d.]+)px/.exec(value);
  if (clamp) return [Number(clamp[1])];
  return [...value.matchAll(/(?<![\w.-])([\d.]+)px(?:\s*\/|\s|;|$)/g)].map((match) => Number(match[1])).slice(0, 1);
}

/** The font-size and font declarations of each rule: [selector, declaration]. */
function fontDeclarations(css) {
  const found = [];
  for (const [, selector, body] of css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    for (const [, property, value] of body.matchAll(/(?:^|;)\s*(font-size|font)\s*:\s*([^;]+)/g)) found.push([selector.trim(), `${property}: ${value.trim()}`]);
  }
  return found;
}

test("the decision sheet sets no text under the 12px floor", () => {
  for (const file of FILES) {
    const declarations = fontDeclarations(readFileSync(file, "utf8")).filter(([selector]) => IN_SHEET.test(selector));
    assert.ok(declarations.length > 0, `${file}: no font sizes found to check`);
    for (const [selector, declaration] of declarations) {
      for (const size of sizesIn(declaration)) assert.ok(size >= FLOOR, `${file}: ${selector} { ${declaration} } is under the ${FLOOR}px floor`);
    }
  }
});

test("the scan catches a small label", () => {
  const [[, declaration]] = fontDeclarations(".qd-choice__new { color: red; font: 800 9px/1.2 var(--pf-mono); }");
  assert.deepEqual(sizesIn(declaration), [9]);
  assert.deepEqual(sizesIn("font-size: clamp(10px, 2vw, 20px)"), [10]);
});
