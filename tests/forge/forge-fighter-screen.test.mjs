// Mobile app-feel #1: Upgrade a fighter (Gold Stars) is one phone screen, its File button in the screen's action row.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const gold = read("app/forge/forge-gold-stars.tsx");
const track = read("app/career/fighter-track-panel.tsx");
const css = read("app/forge/workshop.css");
const screen = read("app/ui/pf-screen.tsx");

test("on a phone the fighter upgrade is a PfScreen whose action row holds the track's buttons", () => {
  assert.match(gold, /import \{ PfScreen, usePfScreen \} from "\.\.\/ui\/pf-screen";/);
  assert.match(gold, /<PfScreen action=\{<div className="forge-track-action" ref=\{setActionRow\} \/>\}>\{page\}<\/PfScreen>/);
  assert.match(gold, /\{\.\.\.\(screen \? \{ actionsInto: actionRow \} : \{\}\)\}/, "only the phone screen moves the buttons");
  assert.match(gold, /return <div className="workshop forge-gold">\{page\}<\/div>;/, "elsewhere the page is unchanged");
});

test("the track renders its buttons in place unless told where; until that row exists, nowhere", () => {
  assert.match(track, /actionsInto\?: HTMLElement \| null;/);
  assert.match(track, /if \(into === undefined\) return actions;\n  return into \? createPortal\(actions, into\) : null;/);
  assert.match(track, /\{placed\(actionsInto, <div className="workshop-actions">/);
  assert.doesNotMatch(read("app/career/personnel-track.tsx"), /actionsInto/, "Personnel keeps them in the track");
});

test("the moved buttons keep 44px, and the screen re-fits when its action row fills", () => {
  assert.match(css, /\.forge-track-action \.workshop-actions \.button \{ min-height: 44px; \}/);
  assert.match(screen, /element\.querySelectorAll<HTMLElement>\(":scope > :is\(\.pf-screen-head, \.pf-screen-action\)"\)\.forEach\(\(row\) => observer\.observe\(row\)\);/);
});
