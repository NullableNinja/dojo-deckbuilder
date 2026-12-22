// The new-player pass's Story explainers (docs/qa/new-player-30min.md): one plain line each, shown once, and each also in
// the Field Manual. Copy only: who narrates and what the player does, main versus side cases, what the board's counters
// and spaces are, and what a lost bout leaves you with.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { manualEntry } from "../../app/learn/field-manual.ts";
import { logNotes } from "../../app/story/story-view.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const hero = JSON.parse(read("content/hero-cards.json")).storyFirstVisit;

test("the first Story card says who writes the Night Book, where, and what the player does", () => {
  assert.match(hero.body, /Ida the night receptionist writes the day’s cases in the Night Book/);
  assert.match(hero.body, /You’re the Field Agent/);
  assert.match(hero.body, /you play one fighter’s side of the story, fights included/);
  assert.doesNotMatch(hero.body, /Paper-Fu/);
});

test("one framing: the autopilot is Auto, never 'your agent'", () => {
  assert.doesNotMatch(read("app/story/story-sheet.tsx"), /your agent fights/);
  assert.match(read("app/story/story-sheet.tsx"), /Odds if Auto fights/);
});

test("the picker marks main and side cases, the legend points at the space info, and the board says what its counters are once", () => {
  const picker = read("app/story/story-arc.tsx");
  assert.match(picker, /`\$\{side\(arcId\) \? "Side case" : "Main case"\} \$\{same\.findIndex/);
  assert.match(read("app/story/story-sheet.tsx"), /Tap any space on the board to see what it does when you land on it or pass it\./);
  const strip = read("app/story/story-strip.tsx");
  assert.match(strip, /useFirstVisit\("story-board-counters"\)/);
  assert.match(strip, /Receipts are this case's money: spend them at the Bake Sale\./);
  assert.match(strip, /<span className="saga-first-short">What are Receipts, Rerolls and Nudges\?<\/span>/, "one line on a short landscape phone");
  assert.match(read("app/story/story.css"), /@media \(max-height: 560px\) and \(orientation: landscape\) \{\n  \.saga-first-note \{ grid-template-columns/);
  for (const id of ["receipts", "reroll", "nudge", "spare-uniform"]) assert.ok(manualEntry(id), `${id} is in the Field Manual`);
});

test("a lost bout says what HP you carry on with", () => {
  assert.deepEqual(logNotes([{ kind: "spareUniform", hp: 13 }]), ["Lost the bout. A Spare Uniform puts you back on the board at half HP (13)"]);
});

test("Merit and Petty Cash say what they do", () => {
  assert.match(manualEntry("merit").gist, /^Raises your Clearance Level; almost every finished match pays it$/);
  assert.match(manualEntry("petty-cash").gist, /^Spending money: every Merit you earn adds one, Spare Merit included$/, "NM-6: the two side by side never read as a mismatch");
  assert.match(manualEntry("petty-cash").meaning, /so it can read more than the Merit on your level bar/);
});

test("closing the closed-run notice hands focus to the arc's heading, never to <body> (Accessibility lane)", () => {
  const notice = read("app/story/story-closed-notice.tsx");
  assert.match(notice, /const replay = \(\) => \{ ref\.current\?\.closest\("\.saga-arcs"\)\?\.querySelector<HTMLElement>\("h1"\)\?\.focus\(\); setOpen\(false\); \};/);
  assert.match(notice, /onClick=\{replay\}>Replay a case<\/button>/);
  assert.match(read("app/story/story-arc.tsx"), /<h1 id=\{titleId\} ref=\{headingRef\} tabIndex=\{-1\}>/, "the heading takes focus");
});
