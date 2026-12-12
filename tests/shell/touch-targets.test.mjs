// 44px touch targets (AGENTS.md): controls that set only a height, or shrank their width below 44px, on phones.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const rule = (css, selector) => {
  const at = css.lastIndexOf(`${selector} {`); // the last rule for it: the one that wins
  assert.notEqual(at, -1, `${selector} has a rule`);
  return css.slice(at, css.indexOf("}", at));
};

test("the phone mat's Mat menu button stays 44px wide when its column sizes to it (icon only: 8 + 22 + 10 = 40px)", () => {
  const button = rule(read("app/mat/phone-mat.css"), ".phone-mat .pm-menu-button");
  assert.match(button, /width: auto;/, "the column beside Auto battle sizes to the button");
  assert.match(button, /min-width: 44px;/);
  assert.match(button, /justify-content: center;/, "the icon stays centred in the wider button");
});

test("Field Manual chips are 44px wide as well as tall, so short terms (Hit, KO, XP) are full targets", () => {
  const chip = rule(read("app/learn/field-manual-page.css"), ".manual-chip");
  assert.match(chip, /min-height: 44px;/);
  assert.match(chip, /min-width: 44px;/);
  assert.match(chip, /justify-content: center;/);
});
