// What a screen reader hears on the Story Auto path (A11Y-D27). The shell check (scripts/check/sr-path.mjs) plays it in
// a browser; these pin the rules that make it right.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { perkName, perkRest } from "../../app/story/perk-name.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const words = (text) => text.split(/\s+/).length;

test("a perk's name is its label and effect in twelve words at most; the rest is its description", () => {
  const spareGi = "Gain 1 Spare Uniform. After a loss, continue at half max HP or use it to retry the boss at half max HP.";
  assert.equal(perkName("Spare Gi", spareGi), "Spare Gi: Gain 1 Spare Uniform.");
  assert.equal(perkRest("Spare Gi", spareGi), "After a loss, continue at half max HP or use it to retry the boss at half max HP.");
  const long = "Every time you land a strike this round, gain one extra Momentum and one Receipt.";
  assert.equal(perkName("Overtime", long), "Overtime", "too long to name: the label alone");
  assert.equal(perkRest("Overtime", long), long, "and the whole effect goes to the description");
  assert.equal(perkName("Heal 1.5", "Gain 1.5 HP. Then rest."), "Heal 1.5: Gain 1.5 HP.", "a decimal is not a full stop");
  assert.equal(perkName("Plain", ""), "Plain");
  assert.ok(words(perkName("Spare Gi", spareGi)) <= 12);
});

test("the perk radio carries the short name and describes the rest (kind, odds, tags)", () => {
  const sheet = read("app/story/story-sheet.tsx");
  assert.match(sheet, /aria-label=\{perkName\(option\.label, option\.text\)\} aria-describedby=\{`\$\{groupId\}-perk-\$\{index\}`\}/);
  assert.match(sheet, /const described = \[perkRest\(option\.label, option\.text\), `\$\{kind\} perk\.`, delta, option\.tags\?\.join\(", "\)\]/);
});

test("a sheet's first focus is the control marked for it, never merely the first button (a card's Inspect)", () => {
  const sheet = read("app/story/story-sheet.tsx");
  assert.match(sheet, /\(ref\.current\?\.querySelector<HTMLElement>\("\[data-autofocus\]"\) \?\? ref\.current\?\.querySelector<HTMLElement>\("button:not\(\[disabled\]\)"\)\)\?\.focus\(\)/);
  assert.doesNotMatch(sheet, /"\[data-autofocus\], button/);
  const cards = read("app/story/story-card.tsx");
  assert.match(cards, /const firstTake = offers\.findIndex\(\(offer\) => offer\.take && !offer\.take\.disabled\);/);
  assert.match(cards, /data-autofocus=\{autoFocus && at === firstTake \? "" : undefined\}/, "the first card the player can take");
  assert.match(cards, /<span aria-live="polite"><span className="sr-only">Card <\/span>\{page \+ 1\} of \{offers\.length\}<\/span>/, "the pager says what it counts");
});

test("the Autopilot status announces only who is in control; a closed away sheet renders nothing inside", () => {
  const status = read("app/ui/campaign-control-status.tsx");
  assert.match(status, /<b><span aria-live="polite">\{OWNERS\[owner\]\}\.<\/span><\/b> \{next\}/);
  assert.doesNotMatch(status, /<p className=\{className\} aria-live/);
  assert.match(read("app/career/away-lane.tsx"), /\{open && <div className="away-sheet__paper">\{children\}<\/div>\}/);
  assert.match(read("scripts/check/shell-check.mjs"), /checkSrPath\(browser, server\.base, failures\)/);
});
