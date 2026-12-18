// Design study W2-07: one fighter picker for Fundamentals, the Job Board, the Quarterly Review and the friend Duel. A
// portrait chip opens the file sheet (a bottom sheet on phones, a centred dialog on wider screens) holding the roster
// as a real listbox. These check the picker's own rules, its keyboard and screen-reader contract, and that the four
// pages use it instead of a native select or a picker of their own.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fightersMatching, optionAfterKey, portraitInitial } from "../../app/ui/fighter-picker.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const chip = read("app/ui/fighter-picker-chip.tsx");
const css = read("app/ui/fighter-picker-chip.css");
const PAGES = ["app/learn/fundamentals-page.tsx", "app/today/job-board-page.tsx", "app/today/quarterly-review-panel.tsx", "app/play/friends-page.tsx"];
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

test("a fighter without a portrait yet shows its initial, never an empty frame", () => {
  assert.equal(portraitInitial("auntie Parry"), "A");
  assert.equal(portraitInitial("   "), "?");
  assert.match(chip, /is-blank/);
});

test("the chip names the choice and the fighter, says it opens a dialog, and opens the file sheet", () => {
  assert.match(chip, /aria-haspopup="dialog"/);
  assert.match(chip, /aria-labelledby=\{`\$\{labelId\} \$\{chipId\}`\}/, "its name is the label plus the fighter shown");
  assert.match(chip, /<FileSheet open=\{open\}/, "one sheet primitive: bottom sheet on phones, dialog on desktop, focus restored");
  assert.doesNotMatch(chip, /<select/);
});

test("the roster is a listbox with one tab stop, selected state and arrow-key movement", () => {
  assert.match(chip, /role="listbox" aria-label=\{label\}/);
  assert.match(chip, /role="option" aria-selected=\{fighter\.id === value\}/);
  assert.match(chip, /tabIndex=\{fighter\.id === roving \? 0 : -1\}/);
  assert.match(chip, /optionAfterKey\(ids, roving, event\.key\)/);
  assert.match(chip, /role="status">No fighters match/, "an empty search says so");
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

test("Fundamentals, the Job Board, the Quarterly Review and the friend Duel all use the one chip", () => {
  for (const path of PAGES) {
    const page = read(path);
    assert.match(page, /<FighterPickerChip /, `${path} uses the shared chip`);
    const selects = page.match(/<select/g) ?? [];
    const teamPicks = path.includes("job-board") ? 1 : 0;
    assert.equal(selects.length, teamPicks, `${path} has no native fighter select (the Job Board keeps only its backup-team picks)`);
  }
  assert.match(read("app/today/job-board-page.tsx"), /className="job-team-picks"[\s\S]{0,400}<select/, "the one select left is the backup team's");
  assert.doesNotMatch(read("app/play/friends-page.tsx"), /PhoneSheet|role="radiogroup" aria-label=\{label\}/, "the Duel's own picker is gone");
  assert.doesNotMatch(read("app/today/quarterly-review-panel.tsx"), /function FighterPicker/, "the Review's own picker is gone");
});

test("the Job Board's \"Choose another fighter\" opens the picker rather than only focusing it", () => {
  assert.match(read("app/today/job-board-page.tsx"), /const chooseFighter = \(\) => fighterPicker\.current\?\.click\(\);/);
});
