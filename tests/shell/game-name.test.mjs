// The game is called "Dojo Deckbuilder" wherever a player can see or hear it (owner, Dec 18, 2026): no "Paper-Fu" in
// JSX text, string literals the app shows, content JSON, the web manifest, index.html or the store copy. Internal names
// (storage keys such as paper-fu-career-v1, event names, CSS tokens, code comments) are not text a player sees, so the
// scan reads strings only: TypeScript's own parser finds them, which keeps comments and identifiers out of it.
//
// Paper-Fu itself stays in the lore, by owner ruling (Dec 18, 2026, on #314): "Paper-Fu IS the name of the martial art
// the Department officially recognizes." Those lines are listed one JSON path at a time in LORE below
// (docs/decisions/gold-stars/paper-fu-sweep.md, GS-16).
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import test from "node:test";
import ts from "typescript";

const ROOT = new URL("../../", import.meta.url).pathname;
const OLD_NAME = /Paper[- ]Fu|PAPER[- ]FU|(?<![A-Za-z])PaperFu(?![A-Za-z])/;

/** Strings that hold the old name on purpose, by file: never shown, each kept for the reason given. */
const KEPT = {
  // The old default screen name, matched so a profile that still carries it is shown as "Field Agent" instead.
  "app/play/play-setup.tsx": ["Paper-Fu Agent"],
};
/**
 * In-world lore, where "Paper-Fu" is the martial art the story is about, not the game's name. Lore copy changes one
 * piece at a time (AGENTS.md), so these exact fields wait for the owner's own pass. Anything else, in these files too,
 * fails.
 */
const LORE = {
  // The rulebook's origin story: the discipline the Department certified.
  "content/rules.json": ["/chapters/0/sections/0/content/3/text"],
  "app/data/rules.json": ["/chapters/0/sections/0/content/3/text"],
  // The world backstory on the Story page: the first schools, teaching from paper, certification going public.
  "content/world-story.json": ["/sections/0/paragraphs/0", "/sections/2/paragraphs/0", "/sections/6/paragraphs/0"],
  // A Boss case: the filing cabinet that started the discipline.
  "content/case-files.json": ["/cases/3/briefing"],
};

const filesUnder = (folder, pattern) => readdirSync(join(ROOT, folder), { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile() && pattern.test(entry.name))
  .map((entry) => relative(ROOT, join(entry.parentPath, entry.name)));

/** Every string a TypeScript or TSX module could show: literals, template text and JSX text. */
function moduleStrings(path) {
  const source = ts.createSourceFile(path, readFileSync(join(ROOT, path), "utf8"), ts.ScriptTarget.Latest, true, path.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const found = [];
  const visit = (node) => {
    if (ts.isStringLiteralLike(node) || ts.isJsxText(node) || ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node)) found.push(node.text);
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

/** Every string value in a JSON document with its JSON path, skipping "$comment"-style notes for authors. */
function jsonStrings(value, path = "", found = []) {
  if (typeof value === "string") found.push({ path, text: value });
  else if (value && typeof value === "object") for (const [key, entry] of Object.entries(value)) if (!key.startsWith("$")) jsonStrings(entry, `${path}/${key}`, found);
  return found;
}

/** A JSON document's offending strings, less the lore fields listed for it. */
const jsonOffenders = (file, document) => jsonStrings(document)
  .filter(({ path, text }) => OLD_NAME.test(text) && !(LORE[file] ?? []).includes(path))
  .map(({ path, text }) => `${file}${path}: ${text.slice(0, 120)}`);

const offenders = (path, strings) => strings.filter((text) => OLD_NAME.test(text) && !(KEPT[path] ?? []).includes(text)).map((text) => `${path}: ${text.trim().slice(0, 120)}`);

test("no module in app/ shows the old name in its text, labels or messages", () => {
  const modules = filesUnder("app", /\.tsx?$/);
  assert.ok(modules.length > 100, "the app's modules are found");
  assert.deepEqual(modules.flatMap((path) => offenders(path, moduleStrings(path))), []);
});

test("content shown to players never calls the game Paper-Fu", () => {
  const documents = [...filesUnder("content", /\.json$/), ...filesUnder("app/data", /\.json$/)]
    .filter((path) => !path.split("/").includes("source"));
  assert.deepEqual(documents.flatMap((path) => jsonOffenders(path, JSON.parse(readFileSync(join(ROOT, path), "utf8")))), []);
});

test("each lore field kept for the owner's pass still exists and still names the discipline", () => {
  for (const [file, paths] of Object.entries(LORE)) {
    const strings = jsonStrings(JSON.parse(readFileSync(join(ROOT, file), "utf8")));
    for (const path of paths) assert.match(strings.find((entry) => entry.path === path)?.text ?? "", OLD_NAME, `${file}${path}: drop it from LORE once it changes`);
  }
});

test("the web manifest, index.html and the store copy use Dojo Deckbuilder", () => {
  const manifest = JSON.parse(readFileSync(join(ROOT, "public/manifest.webmanifest"), "utf8"));
  assert.equal(manifest.name, "Dojo Deckbuilder");
  assert.deepEqual(jsonOffenders("public/manifest.webmanifest", manifest), []);
  const page = readFileSync(join(ROOT, "index.html"), "utf8").replace(/<!--[\s\S]*?-->/g, "");
  assert.match(page, /<title>Dojo Deckbuilder\b/);
  assert.doesNotMatch(page, OLD_NAME);
  for (const path of filesUnder("docs/store", /\.md$/)) assert.doesNotMatch(readFileSync(join(ROOT, path), "utf8"), OLD_NAME, path);
});
