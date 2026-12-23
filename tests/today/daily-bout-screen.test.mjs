// The Daily Bout on an upright phone (APP-FEEL): one screen. The poster and the record scroll in its body; the fight bar
// is its action row, never pinned over the challenge. Elsewhere the fight bar stays in the poster, pinned as before.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const ui = read("app/today/daily-bout-ui.tsx");
const css = read("app/today/daily-bout-phone.css");

test("the fight bar is the screen's action on an upright phone and stays in the poster elsewhere", () => {
  assert.match(ui, /const fight = <DailyFight bout=\{bout\} result=\{result\} streak=\{streak\} pinned=\{!screen\} \/>;/);
  assert.match(ui, /<PfScreen action=\{screen \? fight : undefined\}>/);
  assert.match(ui, /\{!screen && fight\}/);
  assert.match(ui, /className=\{`daily-hero-fight\$\{pinned \? " pf-pinned-cta" : ""\}`\}/, "never pinned inside the action row");
});

test("in the action row the bar leaves its poster grid area and fills the row", () => {
  assert.match(css, /@media \(max-width: 760px\) and \(min-height: 501px\)/);
  assert.match(css, /\.daily-page\.is-screen \.daily-hero \{ grid-template-areas: "heading" "pay" "ring" "challenge" "actions"; \}/, "what a win pays keeps its row under the heading (Mobile-121)");
  assert.match(css, /\.daily-page\.is-screen \.pf-screen-action \.daily-hero-fight \{ grid-area: auto; justify-items: stretch;/);
  assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b|rgb\(|hsl\(/i);
});

test("shell:check measures it on a weekday", () => {
  assert.match(read("scripts/check/phone-screens.mjs"), /\{ hash: "#today\/daily", action: true, clock: "2026-12-22T10:00:00" \},/);
});
