// WCAG 2.5.3 Label in Name on the mat dock: a button's accessible name starts with the words it shows, so a voice
// control user who says what they see ("Declare attack") presses it. The phone dock relabels its commit button with
// the stood card's hint ("Declare attack", "Block", "Reversal", "Practice", ...) but kept the table's name ("Play
// Attack · 1 Power · High"), which shares no words with it.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { commitAccessibleName, commitLabel } from "../../app/mat/dock-commit-label.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

// Every hint the phone dock can show (actionHint, answerHint, and the fallback), each with a table label playLabel
// gives in that state (a digital card's type and facts, an answer with the card's name, a plain card, an arrow).
const DOCK_STATES = [
  { hint: "Attack", play: "Play Attack · 1 Power · High", card: "Basic Jab" },
  { hint: "Attack", play: "Declare Attack →", card: "Basic Jab" },
  { hint: "Play", play: "Play Kata · Heal 1", card: "Breathing Drill" },
  { hint: "Practice", play: "Practice Attack · 2 Power · Low", card: "Basic Shin Kick" },
  { hint: "Swap Weapon", play: "Swap Weapon · Mop", card: "Mop" },
  { hint: "Discard for +1 Focus", play: "Discard for +1 Focus", card: "Bad Habit" },
  { hint: "Block", play: "Block with Defense · 2 Guard · Mid", card: "Center Guard" },
  { hint: "Reversal", play: "Strike back with Attack · 1 Power · High", card: "Basic Jab" },
  { hint: "React", play: "React · Cover Up", card: "Cover Up" },
  { hint: "Play selected card", play: "Play · Wild Swing", card: "Wild Swing" },
];

test("the phone dock's commit button is named by the words it shows, then the card and its facts", () => {
  assert.equal(commitAccessibleName(commitLabel("Attack"), "Play Attack · 1 Power · High", "Basic Jab"), "Declare attack: Basic Jab, 1 Power, High");
  for (const { hint, play, card } of DOCK_STATES) {
    const shown = commitLabel(hint);
    const name = commitAccessibleName(shown, play, card);
    assert.ok(name.startsWith(shown), `"${name}" starts with "${shown}"`);
    assert.ok(name.includes(card), `"${name}" names ${card}`);
    assert.doesNotMatch(name, /→/, "no arrow is read out");
  }
});

test("the phone dock uses those names, and its Read and To hand buttons say their words first", () => {
  const dock = read("app/mat/phone-mat.tsx");
  assert.match(dock, /commitAccessibleName\(/);
  assert.doesNotMatch(dock, /ariaLabel: button\.ariaLabel \?\? button\.label/);
  assert.match(dock, /aria-label=\{`Read all of \$\{stand\.name\}`\}><span aria-hidden="true">⤢<\/span>Read<\/button>/, "Read is read as Read");
  assert.match(dock, /aria-label=\{`To hand: put \$\{stand\.name\} back in your hand`\}><span aria-hidden="true">×<\/span>To hand<\/button>/, "To hand is read as To hand");
});

test("every other relabelled dock button's name starts with its visible words", () => {
  const parts = read("app/mat/mat-parts.tsx");
  const named = [...parts.matchAll(/label: "([^"]+)", ariaLabel: ([A-Z_]+|"[^"]+")/g)];
  assert.ok(named.length > 0, "the scan finds the dock's named buttons");
  for (const [, label, name] of named) {
    const words = name.startsWith('"') ? name.slice(1, -1) : parts.match(new RegExp(`export const ${name} = "([^"]+)"`))[1];
    assert.ok(words.startsWith(label), `${label}: "${words}"`);
  }
});
