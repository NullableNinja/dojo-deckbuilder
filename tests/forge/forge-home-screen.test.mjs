// The Forge hub on an upright phone (APP-FEEL): one screen. The hub scrolls in the body; Start my first card (or + New
// card) is the action row. Wider screens and landscape keep it in the start panel.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const home = read("app/forge/forge-home.tsx");
const css = read("app/forge/forge-home-phone.css");

test("the hub is a PfScreen and its one way in is the action row, in place off a phone screen", () => {
  assert.match(home, /const screen = usePfScreen\(\);/);
  assert.match(home, /<PfScreen action=\{screen \? <div className="forge-start-actions forge-screen-action">\{start\}<\/div> : undefined\}>/);
  assert.match(home, /\{!screen && start\}\n\s*\{returning && <button type="button" className="button ghost" onClick=\{onCards\}>My cards/);
  assert.match(home, /const start = <button type="button" className="button primary forge-start-button" data-tour="forge-start" onClick=\{onNew\}>\{startLabel\(returning\)\}<\/button>;/, "the tour still finds it");
});

test("upright only, unlayered after card-forge.css, tokens only; shell:check measures it", () => {
  assert.match(css, /@media \(max-width: 760px\) and \(min-height: 501px\)/);
  assert.doesNotMatch(css, /@layer/);
  assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b|rgb\(|hsl\(/i);
  assert.match(read("scripts/check/phone-screens.mjs"), /\{ hash: "#forge", action: true \},\n\s*\{ hash: "#forge\/fighter", action: true \},/);
});
