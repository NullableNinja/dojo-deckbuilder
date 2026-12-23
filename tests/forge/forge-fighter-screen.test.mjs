// Mobile app-feel #1: Upgrade a fighter (Gold Stars) is one phone screen, its File button in the screen's action row.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const gold = read("app/forge/forge-gold-stars.tsx");
const track = read("app/career/fighter-track-panel.tsx");
const css = read("app/forge/workshop.css");
const screen = read("app/ui/pf-screen.tsx");

test("the fighter upgrade renders one PfScreen in both modes, so a turned phone keeps the track's state", () => {
  assert.match(gold, /import \{ PfScreen, usePfScreen \} from "\.\.\/ui\/pf-screen";/);
  assert.match(gold, /<PfScreen head=\{balance\} action=\{<div className="forge-track-action" ref=\{setActionRow\} \/>\}>\{page\}<\/PfScreen>/);
  assert.doesNotMatch(gold, /if \(screen\) return <div className="workshop forge-gold is-screen">/, "no second tree for the phone");
  assert.match(gold, /\{\.\.\.\(screen \? \{ actionsInto: actionRow \} : \{\}\)\}/, "only the phone screen moves the buttons");
  assert.match(gold, /const balance = screen \? balanceChip\(wallet\.balance\) : undefined;/, "the head keeps the balance in view on a phone");
  assert.match(gold, /const balanceChip = \(balance: number\) => <span className="forge-gold-chip">/);
});

test("a PfScreen that is not a screen right now passes through and measures nothing", () => {
  assert.match(screen, /const active = usePfScreen\(\);\n  useFitToViewport\(screen, active\);\n  useScrollMemory\(body, active\);/);
  assert.match(screen, /if \(!active\) \{ element\.style\.removeProperty\("--pf-screen-height"\); delete element\.dataset\.fit; return; \}/);
});

test("the track renders its buttons in place unless told where; until that row exists, nowhere", () => {
  assert.match(track, /actionsInto\?: HTMLElement \| null;/);
  assert.match(track, /if \(into === undefined\) return actions;\n  return into \? createPortal\(actions, into\) : null;/);
  assert.match(track, /<TrackActions id=\{id\} into=\{actionsInto\}/);
  assert.doesNotMatch(read("app/career/personnel-track.tsx"), /actionsInto/, "Personnel keeps them in the track");
});

test("one tap at a time: a second within 400ms after a file or a return is ignored", () => {
  assert.match(track, /const TAP_GAP_MS = 400;/);
  assert.match(track, /if \(now - lastTap\.current < TAP_GAP_MS\) return;/);
  assert.match(track, /onClick=\{once\(onFile\)\}/);
  assert.match(track, /onClick=\{once\(onReturn\)\}/);
});

test("while a level waits, its one note sits over the buttons in the action row; focus follows a turned phone", () => {
  assert.match(track, /const noteInRow = into !== undefined && blocked;/);
  assert.match(track, /\{placed\(into, <>\{noteInRow && note\}<div ref=\{box\} className="workshop-actions"/);
  assert.match(track, /\{!noteInRow && note\}/, "never two notes with one id");
  assert.match(track, /if \(index !== null && !box\.current\?\.contains\(document\.activeElement\)\) box\.current\?\.querySelectorAll\("button"\)\[index\]\?\.focus\(\);/);
});

test("File never moves: Return is a smaller ghost above it; the header's chip steps aside for the head's", () => {
  assert.match(css, /\.forge-track-action \.workshop-actions \.button\.ghost \{ order: -1;/);
  assert.match(css, /\.forge-gold\.is-screen \.pf-screen-body \.forge-screen-bar \.forge-gold-chip \{ display: none; \}/);
  assert.match(read("scripts/check/phone-screens.mjs"), /a double tap on File changed \$\{before\.stars\} Gold Stars to \$\{after\.stars\}, not one level filed/);
});

test("the moved buttons keep 44px, and the screen re-fits when its action row fills", () => {
  assert.match(css, /\.forge-track-action \.workshop-actions \.button \{ min-height: 44px; \}/);
  assert.match(screen, /element\.querySelectorAll<HTMLElement>\(":scope > :is\(\.pf-screen-head, \.pf-screen-action\)"\)\.forEach\(\(row\) => observer\.observe\(row\)\);/);
});
