// Design study W2-07: one fighter picker for Fundamentals, the Job Board, the Quarterly Review and the friend Duel. A
// portrait chip opens the file sheet (a bottom sheet on phones, a centred dialog on wider screens) holding the roster
// as a real listbox. These check the picker's own rules, its keyboard and screen-reader contract, and that the four
// pages use it instead of a native select or a picker of their own.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fighterByPrefix, fightersMatching, matchWords, optionAfterKey, portraitInitial } from "../../app/ui/fighter-picker.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const chip = read("app/ui/fighter-picker-chip.tsx");
const css = read("app/ui/fighter-picker-chip.css");
const PAGES = ["app/learn/fundamentals-page.tsx", "app/today/job-board-page.tsx", "app/today/quarterly-review-panel.tsx", "app/play/friend-slip-parts.tsx"];
// The friend Duel's picker lives with the rest of its slip (app/play/friend-slip-parts.tsx); the desk and the
// pass-and-play panel render it from there.
const FRIEND_SLIP_USERS = ["app/play/friends-page.tsx", "app/play/pass-and-play-panel.tsx"];
const fighters = [{ id: "a", name: "Ink Fist" }, { id: "b", name: "Auntie Parry" }, { id: "c", name: "Fax Machine Monk" }];

test("search keeps the roster's order and matches any part of a name, ignoring case", () => {
  assert.deepEqual(fightersMatching(fighters, "").map((fighter) => fighter.id), ["a", "b", "c"]);
  assert.deepEqual(fightersMatching(fighters, "  IN ").map((fighter) => fighter.id), ["a", "c"]);
  assert.deepEqual(fightersMatching(fighters, "nobody"), []);
});

test("arrow keys step and wrap, Home and End jump, other keys are left alone", () => {
  const ids = ["a", "b", "c"];
  assert.equal(optionAfterKey(ids, "a", "ArrowRight"), "b");
  assert.equal(optionAfterKey(ids, "a", "ArrowDown"), "b");
  assert.equal(optionAfterKey(ids, "a", "ArrowLeft"), "c");
  assert.equal(optionAfterKey(ids, "c", "ArrowDown"), "a");
  assert.equal(optionAfterKey(ids, "b", "Home"), "a");
  assert.equal(optionAfterKey(ids, "a", "End"), "c");
  assert.equal(optionAfterKey(ids, "gone", "ArrowUp"), "a", "a filtered-out focus restarts at the first option");
  assert.equal(optionAfterKey(ids, "a", "Enter"), undefined);
  assert.equal(optionAfterKey([], "a", "ArrowDown"), undefined);
});

test("in a grid, Up and Down move a whole row and stop at the edges; Left and Right still step one and wrap", () => {
  const ids = ["a", "b", "c", "d", "e", "f", "g"]; // three columns: a b c / d e f / g
  assert.equal(optionAfterKey(ids, "b", "ArrowDown", 3), "e");
  assert.equal(optionAfterKey(ids, "e", "ArrowUp", 3), "b");
  assert.equal(optionAfterKey(ids, "b", "ArrowUp", 3), "b", "the top row stays put");
  assert.equal(optionAfterKey(ids, "e", "ArrowDown", 3), "e", "no portrait below: stays put");
  assert.equal(optionAfterKey(ids, "d", "ArrowDown", 3), "g");
  assert.equal(optionAfterKey(ids, "c", "ArrowRight", 3), "d");
  assert.equal(optionAfterKey(ids, "a", "ArrowLeft", 3), "g");
});

test("type-ahead goes to the next fighter whose name starts with what was typed, and a repeated letter cycles", () => {
  assert.equal(fighterByPrefix(fighters, "a", "f"), "c");
  assert.equal(fighterByPrefix(fighters, "a", "AU"), "b");
  assert.equal(fighterByPrefix(fighters, "c", "i"), "a", "wraps round");
  const twins = [{ id: "m1", name: "Margo" }, { id: "x", name: "Ink" }, { id: "m2", name: "Master Mimen" }];
  assert.equal(fighterByPrefix(twins, "m1", "m"), "m2");
  assert.equal(fighterByPrefix(twins, "m2", "mm"), "m1", "a repeated letter cycles");
  assert.equal(fighterByPrefix(twins, "m1", "z"), undefined);
  assert.equal(fighterByPrefix(twins, "m1", " "), undefined, "a space is not a search");
});

test("the live region counts what a search shows, or says nothing matches", () => {
  assert.equal(matchWords(1), "1 fighter shown.");
  assert.equal(matchWords(12), "12 fighters shown.");
  assert.equal(matchWords(0), "No fighters match that search.");
});

test("a fighter without a portrait yet shows its initial, never an empty frame", () => {
  assert.equal(portraitInitial("auntie Parry"), "A");
  assert.equal(portraitInitial("   "), "?");
  assert.match(chip, /is-blank/);
});

test("the chip names the choice and the fighter, says it opens a dialog, and opens the file sheet", () => {
  assert.match(chip, /aria-haspopup="dialog"/);
  assert.match(chip, /aria-labelledby=\{`\$\{labelId\} \$\{chipId\}`\}/, "its name is the label plus the fighter shown");
  assert.match(chip, /<FileSheet open=\{open\}/, "one sheet primitive: bottom sheet on phones, dialog on desktop, focus restored");
  assert.match(chip, /chosen\.short \?\? chosen\.name/, "the chip shows the short name; the tiles keep the full one");
  assert.doesNotMatch(chip, /<select/);
});

test("the roster is a listbox with one tab stop, selected state and arrow-key movement", () => {
  assert.match(chip, /role="listbox" aria-label=\{label\}/);
  assert.match(chip, /role="option" aria-selected=\{fighter\.id === value\}/);
  assert.match(chip, /tabIndex=\{fighter\.id === roving \? 0 : -1\}/);
  assert.match(chip, /optionAfterKey\(ids, roving, event\.key, columnsOf\(event\.currentTarget\)\)/, "Up and Down step by the rendered columns");
  assert.match(chip, /fighterByPrefix\(fighters, roving, typed\.current\.text\)/, "type-ahead");
  assert.match(chip, /<p className="sr-only" role="status">\{search\.trim\(\) && fighters\.length \? matchWords\(shown\.length\) : ""\}<\/p>/, "one live region, always mounted");
  assert.equal((chip.match(/role="status"/g) ?? []).length, 1, "the visible empty state is not a second live region");
  assert.match(chip, /No fighters on your roster yet\./, "an empty roster says so");
});

test("every target is 44px or more, focus is visible and nothing moves under reduced motion", () => {
  assert.match(css, /\.fighter-pick-chip \{[^}]*min-height: 56px/);
  assert.match(css, /\.fighter-pick-option \{[^}]*min-height: 44px/);
  assert.match(css, /\.fighter-pick-tools input \{[^}]*min-height: 44px/);
  assert.match(css, /\.fighter-pick-chip:focus-visible \{ outline: 3px solid var\(--pf-focus\)/);
  assert.match(css, /\.fighter-pick-option:focus-visible \{ outline: 3px solid var\(--pf-focus\)/);
  const moving = css.replace(/@media \(prefers-reduced-motion: no-preference\) \{[\s\S]*?\n  \}\n/, "");
  assert.doesNotMatch(moving, /transition|animation|[^-]transform/, "motion only inside the reduced-motion guard");
  assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b|rgb\(/i, "tokens only, so light and dark both come from the theme");
});

test("Tab stays inside the sheet, wrapping at the ends", () => {
  assert.match(read("app/ui/file-sheet.tsx"), /onKeyDown=\{\(event\) => trapTab\(event, ref\.current\)\}/);
});

test("the chosen tile's check mark is decoration, not part of the fighter's name", () => {
  assert.match(css, /\[aria-selected="true"\] b::before \{ content: "✓ " \/ "";/);
});

test("the Review's tiles still show each fighter's HP and Defense, from the card's printed stats", () => {
  const review = read("app/today/quarterly-review-panel.tsx");
  assert.match(review, /pickerFighter\(card, statsNote\(card\)\)/);
  assert.match(review, /characterStats\(card\)\.filter\(\(\{ word \}\) => word === "HP" \|\| word === "DEF"\)/);
});

test("Fundamentals, the Job Board, the Quarterly Review and the friend Duel all use the one chip", () => {
  for (const path of PAGES) {
    const page = read(path);
    assert.match(page, /<FighterPickerChip /, `${path} uses the shared chip`);
    const selects = page.match(/<select/g) ?? [];
    const teamPicks = path.includes("job-board") ? 1 : 0;
    assert.equal(selects.length, teamPicks, `${path} has no native fighter select (the Job Board keeps only its backup-team picks)`);
  }
  assert.match(read("app/today/job-board-page.tsx"), /className="job-team-picks"[\s\S]{0,400}<select/, "the one select left is the backup team's");
  for (const path of FRIEND_SLIP_USERS) {
    const page = read(path);
    assert.match(page, /import \{[^}]*\bFighterPicker\b[^}]*\} from "\.\/friend-slip-parts"/, `${path} takes the friend Duel's picker from its slip parts`);
    assert.equal((page.match(/<select/g) ?? []).length, 0, `${path} has no native fighter select`);
    assert.doesNotMatch(page, /PhoneSheet|role="radiogroup" aria-label=\{label\}/, `${path} has no picker of its own`);
  }
  assert.doesNotMatch(read("app/play/friend-slip-parts.tsx"), /PhoneSheet|role="radiogroup" aria-label=\{label\}/, "the Duel's own picker is gone");
  assert.doesNotMatch(read("app/today/quarterly-review-panel.tsx"), /function FighterPicker/, "the Review's own picker is gone");
});

test("the Job Board's \"Choose another fighter\" opens the picker rather than only focusing it", () => {
  assert.match(read("app/today/job-board-page.tsx"), /const chooseFighter = \(\) => fighterPicker\.current\?\.click\(\);/);
});
