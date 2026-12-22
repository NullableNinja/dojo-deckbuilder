// Mobile app-feel #1: Play on a phone held upright is one screen with Start as its action row; sideways, the ticket's
// rows are one line each so none hides behind the pinned Start strip.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const phone = read("app/play/play-phone.tsx");
const css = read("app/play/play-phone.css");

test("upright, Start is the screen's action row; elsewhere it stays pinned under the ticket", () => {
  assert.match(phone, /import \{ PfScreen, usePfScreen \} from "\.\.\/ui\/pf-screen";/);
  assert.match(phone, /\? <PfScreen action=\{launch\}>\{ticket\}\{props\.matchBrief\}<Elsewhere specials=\{props\.specials\} \/><\/PfScreen>/);
  assert.match(phone, /: <>\{ticket\}\{props\.matchBrief\}\{launch\}<Elsewhere specials=\{props\.specials\} \/><\/>\}/, "the order off a screen is unchanged");
  assert.match(css, /\.play-phone\.is-screen \.pf-screen-action \.play-phone-launch \{ position: static; box-shadow: none; \}/);
  assert.match(read("app/mat/mat.css"), /\.playtest-shell--setup\.play-phone\.is-screen \{ min-height: 0; padding-bottom: 0; \}/, "no foot room left to scroll under the screen");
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
