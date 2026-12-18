// Reserved words (scripts/lib/reserved-words.mjs, docs/cleanup/story-ladder-overlap.md §4): the shipped Story and
// Ladder data keep to their own vocabulary, and a planted word from the other mode fails each check.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { EXCEPTIONS, LADDER_ONLY, STORY_ONLY, reservedWordProblems, reservedWordProblemsIn } from "../../scripts/lib/reserved-words.mjs";
import { checkReservedWords, ladderCheck } from "../../scripts/check/ladder-check.mjs";

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const STORY_DATA = ["content/story/story-mode.json", "content/story/speakers.json", "content/story/campaigns", "content/story/packages"];

test("the shipped Story data uses no Ladder word", () => {
  assert.deepEqual(reservedWordProblemsIn(STORY_DATA, LADDER_ONLY, "Corporate Ladder").errors, []);
});

test("the shipped Ladder data uses no Story word", () => {
  assert.deepEqual(checkReservedWords(read("../../content/field-test.json"), read("../../content/ladder-events.json").events).errors, []);
});

test("a Ladder word planted in Story data is an error, wherever it sits", () => {
  const planted = { tiles: [{ label: "Rest" }, { label: "The Infirmary" }], $comment: "Petty Cash in a comment is fine" };
  const { errors } = reservedWordProblems("content/story/packages/x/board.json", planted, LADDER_ONLY, "Corporate Ladder");
  assert.equal(errors.length, 1);
  assert.match(errors[0], /tiles\[1\]\.label uses "Infirmary"/);
});

test("a Story word planted in Ladder data fails ladder:check", () => {
  const config = read("../../content/field-test.json");
  const events = read("../../content/ladder-events.json").events;
  const office = events.find((event) => event.deck === "office");
  const planted = events.map((event) => (event === office ? { ...event, title: "Roll the dice" } : event));
  const report = ladderCheck(config, planted);
  assert.equal(report.ok, false);
  const section = report.sections.find((each) => each.name.startsWith("reserved words"));
  assert.deepEqual(section.errors, [`ladder event ${office.id}: title uses "dice", a Story Mode word (docs/cleanup/story-ladder-overlap.md §4)`]);
});

test("words are whole words; Receipts only as the capitalised currency", () => {
  const hits = (text, words) => reservedWordProblems("f", { text }, words, "x").errors.length;
  assert.equal(hits("a perky intern", STORY_ONLY), 0);
  assert.equal(hits("two perks", STORY_ONLY), 1);
  assert.equal(hits("keep the receipts", STORY_ONLY), 0);
  assert.equal(hits("spend Receipts", STORY_ONLY), 1);
  assert.equal(hits("a forklift", LADDER_ONLY), 0);
});

test("an exception covers only its own file and text; a pending one is a warning", () => {
  // A reviewed exception (the shape EXCEPTIONS entries take), passed in so the test does not depend on today's list.
  const cutlery = { file: "chapters/dinner/events.json", word: "fork", text: "Forks on the left. Knives on the right.", why: "table cutlery" };
  assert.deepEqual(reservedWordProblems(cutlery.file, { text: cutlery.text }, LADDER_ONLY, "x", [cutlery]), { errors: [], warnings: [] });
  assert.equal(reservedWordProblems("elsewhere.json", { text: cutlery.text }, LADDER_ONLY, "x", [cutlery]).errors.length, 1);
  assert.equal(reservedWordProblems(cutlery.file, { text: cutlery.text }, LADDER_ONLY, "x").errors.length, 1, "with no such exception listed, it is an error");
  const pending = EXCEPTIONS.find((entry) => entry.pending);
  const words = [...STORY_ONLY, ...LADDER_ONLY];
  const found = reservedWordProblems(pending.file, { text: pending.text }, words, "x");
  assert.deepEqual(found.errors, []);
  assert.equal(found.warnings.length, 1);
});
