// The "While you were out" slip on Story pages (lead, Dec 22, owner priority B): it never pins above the board. It
// shows whole above the board until the first move, then folds into a chip in the dock; the picker, a receipt and a
// full-screen scene show none. Filing is unchanged (the lane files the sheet whatever it shows).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("on Story pages the shell's slip goes into the page's slot, or nowhere", () => {
  assert.match(read("app/shell/companion-app.tsx"), /<AwayLane quiet=\{route\.page === "playtest"\} docked=\{route\.page === "campaigns"\} \/>/);
  const lane = read("app/career/away-lane.tsx");
  assert.match(lane, /\{docked \? <DockedLane lane=\{lane\} words=\{slipWords\(progress, summary\)\} \/> : lane\}/, "docked: never under the header");
  assert.match(lane, /const slot = useAwaySlot\(\);\s*return lane && slot \? </, "no slot (the picker, a receipt): no slip");
  assert.match(lane, /\{slip && <WhileYouWereOut /, "the sheet and its filing stay mounted whatever the slip shows");
});

test("Story's board offers the slot above the board until the first move, then in the dock, folded", () => {
  const play = read("app/story/story-play.tsx");
  assert.match(play, /<AwaySlot at="board" step=\{run\.actions\.length\} \/><div className="saga-board-wrap"/);
  assert.match(play, /<footer className="saga-dock">(<StopSlot \/>)?<AwaySlot at="dock" step=\{run\.actions\.length\} \/>/);
  const slot = read("app/career/away-slot.tsx");
  assert.match(slot, /const \[first\] = useState\(step\);\s*const folded = useMediaQuery\(SHORT_LANDSCAPE\) \|\| step > first;\s*const owns = \(at === "dock"\) === folded;/, "one place owns the slip at a time");
  assert.match(slot, /useEffect\(\(\) => \(owns \? awaySlot\.offer\(ref\.current\) : undefined\), \[owns\]\);/, "offered while it owns the slip");
  assert.match(read("app/ui/portal-slot.ts"), /offer: \(element\) => \{ set\(element\); return \(\) => \{ if \(slot === element\) set\(null\); \}; \},/, "leaving the board takes the slot away");
});

test("the folded slip is one chip in the dock: who sparred and File, each a 44px target", () => {
  const css = read("app/career/away-lane.css");
  assert.match(css, /\.away-chip \{ display: none; \}/, "nowhere else");
  assert.match(css, /\.away-slot\[data-folded\] \.away-slip > :not\(\.away-chip, \.sr-only\) \{ display: none; \}/);
  assert.match(css, /\.away-slot\[data-folded\] \.away-chip \{ display: flex;/);
  assert.match(css, /\.away-slot\[data-folded\] \.away-slip \{[^}]*clip-path: none;/, "the card's clipped corner would cut File's corner off");
  assert.match(css, /\.away-slot\[data-folded\] \.away-slip \{ display: block; width: auto;/, "the card's own 380px would push every dock row past a narrow dock's edge");
  assert.match(css, /\.away-chip button \{\s*min-block-size: 44px;/);
  assert.match(read("app/career/away-lane.tsx"), /<button type="button" className="away-chip__open" onClick=\{onOpen\}>\{fighterShortName\(slip\.fighterId\)\} sparred \{summary\.wins \+ summary\.losses\}<\/button>\s*<button type="button" className="away-chip__file" aria-label=/);
});

test("the board's slot has a row of its own, so the board keeps the flexible row and the dock stays on screen", () => {
  const css = read("app/story/story.css");
  assert.match(css, /\.saga-screen \{\s*display: grid; grid-template-rows: auto auto minmax\(0, 1fr\) auto;/, "strip, slot, board, dock");
  assert.match(css, /\.saga-screen > \.away-slot\.is-board \{ grid-row: 2; \}\s*\.saga-screen > \.saga-board-wrap \{ grid-row: 3; \}\s*\.saga-screen > \.saga-dock \{ grid-row: 4; \}/);
});

test("a short phone on its side has no room for the whole slip beside the dock: it starts folded there", () => {
  const slot = read("app/career/away-slot.tsx");
  assert.match(slot, /const SHORT_LANDSCAPE = "\(max-height: 560px\) and \(orientation: landscape\)";/, "the board's side-column layout in story.css");
  assert.match(slot, /const folded = useMediaQuery\(SHORT_LANDSCAPE\) \|\| step > first;/);
});

test("the slip is announced once: its polite status stays put while the slip moves from the board to the dock", () => {
  const lane = read("app/career/away-lane.tsx");
  assert.match(lane, /\{announce && <SlipStatus words=\{slipWords\(progress, summary\)\} \/>\}/, "the lane under the header announces itself");
  assert.match(lane, /return lane && slot \? <>\{createPortal\(lane, slot\)\}<SlipStatus words=\{words\} \/><\/> : null;/, "docked: the status lives outside the moving portal");
  assert.match(lane, /announce=\{!docked\}/);
});

test("the chip's File button says whose report it files", () => {
  assert.match(read("app/career/away-lane.tsx"), /<button type="button" className="away-chip__file" aria-label=\{`File \$\{fighterShortName\(slip\.fighterId\)\}'s sparring report`\} onClick=\{onCollect\}>File<\/button>/);
});
