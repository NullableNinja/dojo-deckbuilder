// The rename map (tests/content/retired-names.json; the names code reads are content/player-names.json, docs/decisions/pay-stub-names.md NM-1..NM-10): a retired player-facing name
// never comes back in the places it was retired from. Field Manual `alias` lists are skipped on purpose: they keep an
// old name searchable. Card text is never in scope (it lives in app/data and content/editions, which no entry names).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const ROOT = new URL("../../", import.meta.url).pathname;
const MAP = JSON.parse(readFileSync(join(ROOT, "tests/content/retired-names.json"), "utf8"));
const NAMES = JSON.parse(readFileSync(join(ROOT, "content/player-names.json"), "utf8")).names;
const TEXT = /\.(?:tsx?|mjs|json|css|html|md)$/;

/** Every text file at `path` (a file or a folder), repo-relative. */
function filesIn(path) {
  const full = join(ROOT, path);
  if (!statSync(full).isDirectory()) return [path];
  return readdirSync(full).flatMap((name) => filesIn(join(path, name))).filter((file) => TEXT.test(file));
}

/** A file's text, less any Field Manual alias list. */
const readable = (file) => readFileSync(join(ROOT, file), "utf8").replace(/"alias":\s*\[[^\]]*\]/g, "");

/** Each line in `in` that uses `entry`'s retired name. */
function hits(entry) {
  const pattern = new RegExp(entry.match, `g${entry.flags ?? "i"}`);
  return entry.in.flatMap(filesIn).flatMap((file) => readable(file).split("\n").flatMap((line, at) => (line.match(pattern) ? [`${relative(ROOT, join(ROOT, file))}:${at + 1}`] : [])));
}

test("every retired name says what replaced it, under which decision, and where it was retired", () => {
  for (const entry of MAP.retired) {
    assert.ok(entry.name && entry.now && entry.decision && entry.in.length, JSON.stringify(entry));
    assert.ok(entry.in.every((path) => statSync(join(ROOT, path))), `${entry.name}: every place exists`);
  }
});

for (const entry of MAP.retired) {
  test(`"${entry.name}" stays retired (now "${entry.now}", ${entry.decision})`, () => {
    assert.deepEqual(hits(entry), []);
  });
}

test("a planted old name is caught, and an alias list or card name is not", () => {
  const merit = MAP.retired.find((entry) => entry.now === "Spare Merit");
  const pattern = new RegExp(merit.match, "i");
  assert.ok(pattern.test("+40 Merit only"));
  assert.ok(!pattern.test("Spare Merit"));
  assert.ok(!pattern.test('"alias": ["merit only"]'.replace(/"alias":\s*\[[^\]]*\]/g, "")));
  const cash = new RegExp(MAP.retired.find((entry) => entry.now === "Per Diem").match, "i");
  assert.ok(cash.test("Need 2 more Petty Cash"));
  assert.ok(!cash.test("Locker Key: Petty Cash Letter Opener"), "a card's name is card text");
});

test("a Gold Star paid before the Card Forge opens says when it opens (NM-9), and the two Story papers that pay one use it", async () => {
  const { goldStarUse } = await import("../../app/career/gold-star-words.ts");
  assert.equal(goldStarUse(null), "for the Card Forge");
  assert.equal(goldStarUse(7), "for the Card Forge, which opens at Clearance Level 7");
  for (const file of ["app/story/story-receipt.tsx", "app/story/story-arc-complete.tsx"]) {
    const source = readFileSync(join(ROOT, file), "utf8");
    assert.match(source, /\{goldStarUse\(forgeOpensAt\)\}/, file);
    assert.doesNotMatch(source, /, for the Forge\b/, `${file}: no bare "for the Forge"`);
  }
});

test("the Office Pool and the Gold Seal link their Field Manual terms (NM-7, NM-8)", async () => {
  const manual = JSON.parse(readFileSync(join(ROOT, "content/field-manual.json"), "utf8"));
  assert.ok(manual.entries.some((entry) => entry.id === "office-pool" && entry.term === "Office Pool"));
  assert.match(readFileSync(join(ROOT, "app/today/activity-schedule.ts"), "utf8"), /label: "Office Pool", term: "office-pool",/);
  assert.match(readFileSync(join(ROOT, "app/home/bulletin-board.tsx"), "utf8"), /activity\.term \? <Term id=\{activity\.term\}>\{activity\.label\}<\/Term> : activity\.label/);
  assert.match(readFileSync(join(ROOT, "app/ladder/run-start-grade.tsx"), "utf8"), /<Term id="seals">Gold Seal<\/Term>/);
});

test("Diploma and Timesheet are folded into Clearance Level and Merit, and still found by their names (NM-1, NM-10)", () => {
  const manual = JSON.parse(readFileSync(join(ROOT, "content/field-manual.json"), "utf8"));
  const entry = (id) => manual.entries.find((each) => each.id === id);
  assert.equal(entry("diploma"), undefined);
  assert.equal(entry("timesheet"), undefined);
  assert.ok(entry("clearance-level").alias.includes("diploma") && /Diploma/.test(entry("clearance-level").meaning));
  assert.ok(entry("merit").alias.includes("timesheet") && /Timesheet/.test(entry("merit").meaning) && /Paid Time Off/.test(entry("merit").meaning));
  assert.ok(manual.entries.some((each) => each.related?.length), "entries relate to others, so the folded names were looked for");
  for (const each of manual.entries) for (const id of each.related ?? []) assert.ok(!["diploma", "timesheet"].includes(id), `${each.id} still relates to the folded ${id}`);
});

test("every name in content/player-names.json is one the code reads (the Shell carries it, so nothing unused)", () => {
  const sources = filesIn("app").filter((file) => /\.tsx?$/.test(file)).map((file) => readFileSync(join(ROOT, file), "utf8")).join("\n");
  for (const key of Object.keys(NAMES)) assert.match(sources, new RegExp(`names\\.${key}\\b`), key);
});

test("the Manual's Petty Cash entry names Per Diem as the Ladder's own money, and a search for it lands there", () => {
  const manual = JSON.parse(readFileSync(join(ROOT, "content/field-manual.json"), "utf8"));
  const petty = manual.entries.find((entry) => entry.id === "petty-cash");
  assert.match(petty.meaning, /Per Diem is separate: a Corporate Ladder run's own money\./);
  assert.ok(petty.alias.includes("per diem"));
});

test("every Term link names a Field Manual entry or rule that exists, so a folded term never leaves a dead link", async () => {
  const { manualEntry } = await import("../../app/learn/field-manual.ts");
  const ids = new Set();
  for (const file of filesIn("app").filter((path) => /\.tsx?$/.test(path))) {
    const source = readFileSync(join(ROOT, file), "utf8");
    for (const [, id] of source.matchAll(/<Term id="([^"]+)"/g)) ids.add(`${file} ${id}`);
    const lineTerms = /LINE_TERMS[^=]*=\s*\{([^}]*)\}/.exec(source)?.[1] ?? "";
    for (const [, id] of lineTerms.matchAll(/:\s*"([^"]+)"/g)) ids.add(`${file} ${id}`);
  }
  assert.ok(ids.size >= 5, "found the links");
  for (const each of ids) assert.ok(manualEntry(each.split(" ")[1]), `${each}: no such entry`);
});
