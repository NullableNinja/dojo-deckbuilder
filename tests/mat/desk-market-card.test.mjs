// The Acquisition Desk's Market tile (PlayCard in app/mat/mat-hand-fan.tsx, styled in app/mat/mat.css): a digital face
// is drawn alone, so the raster tile's own name and rules strip can never print over the face's; a card that can be
// bought says "Buy" in words on its tile, not by the border's colour alone; and the inspect control is one 44px target
// styled by one owner, with tokens only and no green (green is the guard's).
// The geometry in a browser: scripts/check/desk-market.mjs.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(path, "utf8");
const withoutComments = (css) => css.replace(/\/\*[\s\S]*?\*\//g, "");
/** Every innermost rule of a stylesheet as [selector, declarations]. */
const rulesOf = (css) => [...withoutComments(css).matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) => [selector.trim(), body]);
const matRules = rulesOf(read("app/mat/mat.css"));
const inspectRules = matRules.filter(([selector]) => selector.includes("play-card-inspect"));
const fan = read("app/mat/mat-hand-fan.tsx");

test("a digital face is the whole tile: the raster name, rules, type strip and cost line render only for a raster", () => {
  const playCard = fan.slice(fan.indexOf("export function PlayCard"));
  assert.match(playCard, /\{digital\s*\?\s*<>?<span className="play-card-face">[\s\S]*?:\s*<RasterTile /, "PlayCard draws the face or the raster tile, never both");
  assert.doesNotMatch(playCard, /className="play-card-(kind|fallback|meta)"/, "the raster-only parts live in RasterTile alone");
  const raster = fan.slice(fan.indexOf("function RasterTile"), fan.indexOf("export function PlayCard"));
  for (const part of ["art-window", "kind", "fallback", "meta"]) assert.match(raster, new RegExp(`className="play-card-${part}"`), part);
  assert.match(playCard, /const offered = hint && !disabled \? hint : null;/, "the offered move is the hint of a card that can be used");
  assert.match(playCard, /\{offered && <span className="play-card-hint">\{hint\}<\/span>\}/, "a digital tile names the move it offers in words");
  const chip = matRules.find(([selector]) => selector === ".ascend-market-grid .play-card-hint");
  assert.ok(chip, "one rule owns the Buy chip");
  assert.match(chip[1], /font:\s*\d+\s+var\(--pf-text-floor\)/, "the Buy chip's words sit at the text floor, never under it");
  assert.doesNotMatch(withoutComments(read("app/mat/match-hand.css")), /is-digital[^{]*play-card-(kind|fallback|meta)/, "no stylesheet has to hide raster parts under a face");
});

test("the inspect control is a 44px square target holding a compact lens", () => {
  const button = inspectRules.find(([selector]) => selector === ".ascend-market-grid .play-card-inspect");
  assert.ok(button, "one rule owns the control");
  assert.match(button[1], /width:\s*44px/);
  assert.match(button[1], /height:\s*44px/);
  assert.match(fan, /className="play-card-inspect"[^>]*><span className="play-card-inspect-lens" aria-hidden="true" \/><\/button>/);
});

test("the inspect control's rules use tokens only, no green and no !important", () => {
  assert.ok(inspectRules.length > 0);
  for (const [selector, body] of inspectRules) {
    assert.ok(selector.includes(".ascend-market-grid") || selector.startsWith(".play-card-inspect-lens"), `${selector}: scoped to the Market`);
    assert.doesNotMatch(body, /!important/, `${selector}: no !important`);
    assert.doesNotMatch(body, /#[0-9a-f]{3,8}\b|rgba?\(/i, `${selector}: colours come from tokens`);
  }
  const lens = inspectRules.find(([selector]) => selector === ".play-card-inspect-lens");
  assert.match(lens[1], /background:\s*var\(--pf-ink-panel\)/, "the lens is the ink-panel structure fill");
});

test("a digital face fills its tile and keeps a 44px foot for the Buy chip and the lens, in every face", () => {
  const tile = matRules.find(([selector]) => selector === ".ascend-market-grid .play-card.is-digital");
  assert.match(tile?.[1] ?? "", /--face-foot-room:\s*44px/, "the tile asks the face for one 44px control's foot");
  const face = matRules.find(([selector]) => selector === ".ascend-market-grid .play-card.is-digital .play-card-face");
  assert.match(face?.[1] ?? "", /grid-row:\s*1 \/ -1/, "the face spans the whole tile");
  assert.match(face[1], /height:\s*100%/);
  const chip = matRules.find(([selector]) => selector === ".ascend-market-grid .play-card-hint");
  assert.match(chip[1], /right:\s*49px/, "the Buy chip stands just left of the 44px inspect target");
  // Every face keeps the room free of words; unset, it adds nothing.
  for (const [path, selector] of [["app/cards/card-face-standard.css", ".sf-paper"], ["app/cards/card-face-two-faces.css", ".tf-main"], ["app/cards/card-face.css", ".pf-face-sheet"]]) {
    const rule = rulesOf(read(path)).find(([name]) => name === selector);
    assert.match(rule?.[1] ?? "", /padding:[^;]*var\(--face-foot-room, 0px\)/, `${path} ${selector} keeps the foot room`);
  }
});
