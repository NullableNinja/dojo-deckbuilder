// The Overhaul v2 copy check (scripts/check/overhaul-copy-check.mjs, run by npm run content:check): each copy file must
// be there and must hold real copy. A missing file, an empty plain-words list, a Ladder dice file without its gambles
// or a Daily Climb without its weekday lines must be reported, never skipped (the lane's can't-fail audit).
import test from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { checkOverhaulCopy } from "../../scripts/check/overhaul-copy-check.mjs";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));

/** A scratch copy of content/ to break; the check's report collected as [path, level, text]. */
function scratch(change) {
  const root = mkdtempSync(join(tmpdir(), "overhaul-copy-"));
  cpSync(join(ROOT, "content"), join(root, "content"), { recursive: true });
  const edit = (rel, fn) => { const path = join(root, rel); writeFileSync(path, JSON.stringify(fn(JSON.parse(readFileSync(path, "utf8"))))); };
  const remove = (rel) => rmSync(join(root, rel));
  change?.({ edit, remove });
  const reports = [];
  checkOverhaulCopy(root, (path, level, text) => reports.push([path, level, text]));
  rmSync(root, { recursive: true, force: true });
  return { errors: reports.filter(([, level]) => level === "error"), reports };
}

test("the shipped copy files pass, all seven of them", () => {
  const { errors, reports } = scratch();
  assert.deepEqual(errors, []);
  assert.equal(reports.filter(([, level]) => level === "ok").length, 7);
});

test("a missing copy file is an error, not a skip", () => {
  const { errors } = scratch(({ remove }) => remove("content/hero-cards.json"));
  assert.deepEqual(errors, [["content/hero-cards.json", "error", "is missing."]]);
});

test("an empty plain-words file is an error", () => {
  const { errors } = scratch(({ edit }) => edit("content/item-plain-words.json", () => ({})));
  assert.deepEqual(errors.map(([path, , text]) => [path, text]), [["content/item-plain-words.json", "has no wording at all."]]);
});

test("Ladder dice without gamble stops is an error", () => {
  const { errors } = scratch(({ edit }) => edit("content/ladder-dice.json", (data) => ({ ...data, gamblePrompts: [] })));
  assert.deepEqual(errors.map(([, , text]) => text), ["has no gamble prompts."]);
});

test("a Daily Climb without a name, a weekday line or its notices is an error", () => {
  assert.deepEqual(scratch(({ edit }) => edit("content/daily-climb.json", () => ({ version: 1 }))).errors.map(([, , text]) => text),
    ["needs a name and a description.", "has no weekday line for monday, tuesday, wednesday, thursday, friday, saturday, sunday.", "has no Building Notice headlines."]);
  assert.deepEqual(scratch(({ edit }) => edit("content/daily-climb.json", (data) => ({ ...data, weekdayFlavour: { ...data.weekdayFlavour, sunday: " " } }))).errors.map(([, , text]) => text),
    ["has no weekday line for sunday."]);
  assert.deepEqual(scratch(({ edit }) => edit("content/daily-climb.json", (data) => ({ ...data, buildingNoticeHeadlines: [{ id: "x" }] }))).errors.map(([, , text]) => text),
    ["every Building Notice needs an id and a headline."]);
});
