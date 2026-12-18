// The bout reel's name plates (app/mat/bout-reel-dialog.css), as Ringside and the Corporate Ladder show them: a long
// fighter name wraps to a second line instead of being cut ("Flaming Monk Dude Broski" lost its end at 390x844). Checked
// in a browser at 360, 390 and 412 wide with the longest short name below; this pins the rule that made it fit.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../../app/mat/bout-reel-dialog.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const cards = JSON.parse(readFileSync(new URL("../../app/data/cards.json", import.meta.url), "utf8")).cards;
const rule = (selector) => css.match(new RegExp(`${selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} \\{([^}]*)\\}`))?.[1] ?? "";

test("a reel name wraps to two lines and is clipped only past the second", () => {
  const name = rule(".bout-reel:is(dialog, .bout-reel--inline) .reel-hp b");
  assert.match(name, /white-space: normal/);
  assert.match(name, /-webkit-line-clamp: 2/);
  assert.match(name, /overflow-wrap: anywhere/);
  assert.match(rule(".bout-reel:is(dialog, .bout-reel--inline) .reel-hp span"), /flex: none/, "the HP figures never squeeze the name");
});

test("on phones both plates keep room for two lines, and the narrowest phones step the name down once", () => {
  const phones = css.slice(css.indexOf("@media (max-width: 560px) {\n  .bout-reel__stage"));
  assert.match(phones, /\.bout-reel:is\(dialog, \.bout-reel--inline\) \.reel-hp \{ min-height: 44px; \}/);
  assert.match(css, /@media \(max-width: 380px\) \{ \.bout-reel:is\(dialog, \.bout-reel--inline\) \.reel-hp b \{ font-size: 12px; \} \}/);
});

test("the live mat's dock keeps its own one-line plates", () => {
  assert.doesNotMatch(css, /(^|[\s,}])\.bout-reel \.reel-hp/m, "the wrap is scoped to the reel (a dialog, or an inline reel), not the live dock's section.bout-reel");
});

test("no fighter's short name is longer than the one the fit was checked with", () => {
  const longest = cards.filter((card) => card.cardType === "Character").map((card) => card.name.split(",")[0]).sort((a, b) => b.length - a.length)[0];
  assert.ok(longest.length <= "Three Squirrels in One Gi".length, `"${longest}" is longer than the checked name: re-check the reel at 360 wide`);
});
