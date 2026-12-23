// A card badge's number is measured against the colour painted under it (A11Y-D30): the badge's fill sits behind the
// digits, so a contrast checker that cannot see the badge's mask still measures --on on --fill. The pair passes AA in
// both themes, and the axe probe excludes nothing.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

/** WCAG contrast ratio of two #rrggbb colours. */
function contrast(a, b) {
  const luminance = (hex) => {
    const [r, g, bl] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

test("the badge numbers carry the badge's fill, so a checker measures the painted pair", () => {
  assert.match(read("app/cards/character-card.css"), /\.cf-num \{[^}]*background: var\(--fill\);/);
  assert.match(read("app/cards/card-face-standard.css"), /\.sf-num \{[^}]*background: var\(--fill\);/);
  assert.doesNotMatch(read("scripts/probes/a11y-axe.mjs"), /MEASURED_BY_HAND|measuredByHand/, "axe excludes nothing");
});

test("every card type's badge colours pass AA (4.5:1) in light and in dark", () => {
  const globals = read("app/ui/globals.css");
  const themes = [globals.slice(0, globals.indexOf("--pf-type-attack: #f3866c")), globals.slice(globals.indexOf("--pf-type-attack: #f3866c"))];
  for (const [index, block] of themes.entries()) {
    const pairs = [...block.matchAll(/--pf-type-([a-z]+): (#[0-9a-f]{6}); --pf-type-\1-on: (#[0-9a-f]{6});/g)];
    assert.ok(pairs.length >= 7, `found the card types in theme ${index}`);
    for (const [, type, fill, on] of pairs) assert.ok(contrast(fill, on) >= 4.5, `${index ? "dark" : "light"} ${type}: ${contrast(fill, on).toFixed(2)}:1`);
  }
});
