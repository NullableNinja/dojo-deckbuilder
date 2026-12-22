// Mobile app-feel #1: Play on a phone held upright is one screen with Start as its action row; sideways, the ticket's
// rows are one line each so none hides behind the pinned Start strip.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const phone = read("app/play/play-phone.tsx");
const css = read("app/play/play-phone.css");

test("one tree in both modes: upright Start is the action row, sideways the screen passes through", () => {
  assert.match(phone, /import \{ PfScreen, usePfScreen \} from "\.\.\/ui\/pf-screen";/);
  assert.match(phone, /<PfScreen action=\{launch\}>\{ticket\}\{props\.matchBrief\}<Elsewhere specials=\{props\.specials\} \/><\/PfScreen>/);
  assert.doesNotMatch(phone, /screen\s*\?\s*<PfScreen/, "no second tree: a turned phone keeps the ticket, its open ability and the focus");
  assert.match(css, /\.play-phone\.is-screen \.pf-screen-action \.play-phone-launch \{ position: static; box-shadow: none; \}/);
  assert.match(read("scripts/check/phone-screens.mjs"), /await checkPlayRotation\(browser, base, failures\);/);
});

test("the setup shell's foot room is reset in Play's own lazy sheet, not the shell's", () => {
  assert.match(css, /\n@media \(max-width: 760px\) and \(min-height: 501px\) \{\n  \.playtest-shell--setup\.play-phone\.is-screen \{ min-height: 0; padding-bottom: 0; \}\n\}/, "unlayered, to meet mat.css's unlayered rules");
  assert.doesNotMatch(read("app/mat/mat.css"), /play-phone/);
});

test("the match ticket is its own component, so PlayPhone keeps to the layout", () => {
  assert.match(phone, /function MatchTicket\(\{ props, modes, onSheet \}/);
  assert.match(phone, /const ticket = <MatchTicket props=\{props\} modes=\{modes\} onSheet=\{setSheet\} \/>;/);
});

test("sideways, each ticket row is one line, so the Cards row ends above the pinned Start strip", () => {
  assert.match(css, /@media \(min-width: 560px\) and \(max-height: 520px\) and \(pointer: coarse\) \{/);
  assert.match(css, /\.play-ticket-phone__rows \.play-phone-row \{ min-height: 44px; grid-template-columns: auto minmax\(0, 1fr\) auto; grid-template-areas: "label value change";/);
  assert.match(css, /\.play-ticket-phone__rows \.play-phone-row__extra \{ overflow: hidden; text-overflow: ellipsis; white-space: nowrap; \}/);
});
