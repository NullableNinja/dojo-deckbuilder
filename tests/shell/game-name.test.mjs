// The game is called "Dojo Deckbuilder" wherever a player can see or hear it (owner, Dec 18, 2026): no "Paper-Fu" in
// text the app, the engine or the service worker shows, CSS content, content JSON, the web manifest, index.html, the
// names of files a player downloads, card-back marks or the store copy. Internal names (storage keys and ids such as
// paper-fu-career-v1 or paper-fu:open-id-card, paperfu.* effect handlers, code comments) are not text a player sees:
// a string passes only when every old-name match sits inside a token of exactly that internal shape, and never when it
// is a file name. Module strings come from TypeScript's own parser, so comments and identifiers stay out of the scan.
//
// Paper-Fu itself stays in the lore, by owner ruling (Dec 18, 2026, on #314): "Paper-Fu IS the name of the martial art
// the Department officially recognizes." Those lines are listed below by JSON path and the exact words allowed in each
// (docs/decisions/gold-stars/paper-fu-sweep.md, GS-16); any other mention in the same field still fails.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import test from "node:test";
import ts from "typescript";

const ROOT = new URL("../../", import.meta.url).pathname;
/**
 * Any spelling: any letter case, with or without a space, hyphen, soft hyphen or Unicode dash between the words. A
 * letter straight after "fu" is another word ("paper furnace"), not the name.
 */
const OLD_NAME = /paper[\s\-\u00ad\u2010-\u2015]?fu(?![a-z])/gi;
/** The only shapes the old name may take: a (namespaced) storage key, save format or event id, or an effect handler id. */
const INTERNAL_ID = /^(?:(?:[a-z0-9-]+:)?paper-fu[-:][a-z0-9.:-]*|paperfu\.[A-Za-z]+)$/;
const FILE_NAME = /\.(?:json|png|jpe?g|webp|gif|zip|txt|csv|svg|pdf)\b/i;
const TOKEN_CHAR = /[A-Za-z0-9._:\-\u00ad\u2010-\u2015]/;

/** Strings that hold the old name on purpose, by file: never shown as the game's name, each kept for the reason given. */
const KEPT = {
  // The old default screen name, matched so a profile that still carries it is shown as "Field Agent" instead.
  "app/play/play-setup.tsx": ["Paper-Fu Agent"],
  // The same retired default names, matched in lower case so they are replaced by a generated agent name.
  "app/platform/agent-identity.ts": ["paper-fu agent", "paper fu agent"],
  // Screen names nobody may take, so no player can pose as the game's staff.
  "content/agent-names.json": ["paperfu"],
  // The durability analysis's model label: an engine record locked by a fixture, never on screen.
  "engine/durability.mjs": ["Paper-Fu combat-v3 hidden per-instance condition"],
  // The history-state key an open overlay is filed under: browser state, never on screen.
  "app/shell/routing.ts": ["paperFuOverlay"],
  // The rulebook's first chapter id: links point at it, and ids stay (the lead's call, F9).
  "content/rules.json": ["1-welcome-to-paper-fu"],
  "app/data/rules.json": ["1-welcome-to-paper-fu"],
};

const RULES_LORE = {
  // The rulebook's opening line: the game is about the discipline.
  "/chapters/0/intro/0/text": ["about Paper-Fu, a government-approved martial art"],
  // The rulebook's origin story: the discipline the Department certified.
  "/chapters/0/sections/0/content/3/text": ["The result was Paper-Fu: a government-approved discipline", "whether Paper-Fu earns another year of funding"],
};
/** Lore fields by JSON path, with the exact words in each that name the martial art. */
const LORE = {
  "content/rules.json": RULES_LORE,
  "app/data/rules.json": RULES_LORE,
  // The world backstory on the Story page: the first schools, teaching from paper, certification going public.
  "content/world-story.json": {
    "/sections/0/paragraphs/0": ["The earliest Paper-Fu schools"],
    "/sections/2/paragraphs/0": ["became Paper-Fu: a martial art"],
    "/sections/6/paragraphs/0": ["made Paper-Fu public"],
  },
  // A Boss case: the filing cabinet that started the discipline.
  "content/case-files.json": { "/cases/3/briefing": ["started Paper-Fu"] },
  // The Fundamentals finale: the white belt is a rank in the martial art, not in the game (the lead's call, F6).
  "content/fundamentals.json": { "/finale/certification": ["Welcome to Paper-Fu. A white belt is a beginning, not a receipt for expertise."] },
};

/** The run of id-like characters around a match, without a sentence's closing full stop. */
function tokenAround(text, start, end) {
  while (start > 0 && TOKEN_CHAR.test(text[start - 1])) start -= 1;
  while (end < text.length && TOKEN_CHAR.test(text[end])) end += 1;
  return text.slice(start, end).replace(/\.+$/, "");
}

/** True when a player could see the old name in this text: as a file name, or anywhere but inside an internal id. */
function leaks(text) {
  const matches = [...text.matchAll(OLD_NAME)];
  if (!matches.length) return false;
  if (FILE_NAME.test(text)) return true;
  return matches.some((match) => !INTERNAL_ID.test(tokenAround(text, match.index, match.index + match[0].length)));
}

const filesUnder = (folder, pattern) => readdirSync(join(ROOT, folder), { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile() && pattern.test(entry.name))
  .map((entry) => relative(ROOT, join(entry.parentPath, entry.name)));
const read = (path) => readFileSync(join(ROOT, path), "utf8");

/** Every string a script could show: literals, whole template literals (with ${} for each value) and JSX text. */
function scriptStrings(path) {
  const kind = path.endsWith(".tsx") ? ts.ScriptKind.TSX : path.endsWith(".ts") ? ts.ScriptKind.TS : ts.ScriptKind.JS;
  const found = [];
  const visit = (node) => {
    if (ts.isTemplateExpression(node)) {
      found.push(node.head.text + node.templateSpans.map((span) => `\${}${span.literal.text}`).join(""));
      node.templateSpans.forEach((span) => visit(span.expression));
      return;
    }
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node) || ts.isJsxText(node)) found.push(node.text);
    ts.forEachChild(node, visit);
  };
  visit(ts.createSourceFile(path, read(path), ts.ScriptTarget.Latest, true, kind));
  return found;
}

/** Every string value in a JSON document with its JSON path, skipping "$comment"-style notes for authors. */
function jsonStrings(value, path = "", found = []) {
  if (typeof value === "string") found.push({ path, text: value });
  else if (value && typeof value === "object") for (const [key, entry] of Object.entries(value)) if (!key.startsWith("$")) jsonStrings(entry, `${path}/${key}`, found);
  return found;
}

const kept = (file, text) => (KEPT[file] ?? []).includes(text);
const offenders = (file, strings) => strings.filter((text) => leaks(text) && !kept(file, text)).map((text) => `${file}: ${text.trim().slice(0, 120)}`);

/** A lore field less its allowed words; the rest must not name the game. */
function loreRemainder(file, path, text) {
  return LORE[file][path].reduce((rest, words) => {
    assert.ok(rest.includes(words), `${file}${path} still says "${words}" (drop it from LORE once it changes)`);
    return rest.replace(words, "");
  }, text);
}

function jsonOffenders(file, document) {
  return jsonStrings(document).flatMap(({ path, text }) => {
    const shown = LORE[file]?.[path] ? loreRemainder(file, path, text) : text;
    return leaks(shown) && !kept(file, text) ? [`${file}${path}: ${text.slice(0, 120)}`] : [];
  });
}

test("the scan catches every spelling and every file name, and lets internal ids through", () => {
  for (const shown of ["Paper-Fu", "paper-fu", "Paper-fu", "PAPER FU", "PaperFu", "#PaperFu", "Paper\u2011Fu", "Paper\u00adFu", "paper-fu-ko.png", "paper-fu-save-${}.json", "Welcome to Paper-Fu.", "the paper-fu way"]) assert.ok(leaks(shown), shown);
  for (const internal of ["paper-fu-career-v1", "paper-fu:open-id-card", "paper-fu:paper-fu-theme", "paperfu.weaponContribution", "paper-fu-companion-", "Paper furnace", "Dojo Deckbuilder"]) assert.ok(!leaks(internal), internal);
});

test("no app, engine or service-worker string shows the old name", () => {
  const scripts = [...filesUnder("app", /\.tsx?$/), ...filesUnder("engine", /\.mjs$/), ...filesUnder("public", /\.js$/)];
  assert.ok(scripts.length > 200, "the scripts are found");
  assert.deepEqual(scripts.flatMap((path) => offenders(path, scriptStrings(path))), []);
});

test("no stylesheet's content: value shows the old name", () => {
  const values = (path) => [...read(path).matchAll(/content:\s*(["'])(.*?)\1/g)].map((match) => match[2]);
  assert.deepEqual(filesUnder("app", /\.css$/).flatMap((path) => offenders(path, values(path))), []);
});

test("every card-back mark reads Dojo, the foil reveal's included", () => {
  const marks = filesUnder("app", /\.tsx$/).flatMap((path) => [...read(path).matchAll(/(?:pack-card-back|cosmetic-back)[^>]*>\s*<b>([^<]*)<\/b>/g)].map((match) => `${path}: ${match[1]}`));
  assert.ok(marks.length >= 3, "the pack, wardrobe and foil card backs are found");
  assert.deepEqual(marks.filter((mark) => !mark.endsWith(": Dojo")), []);
});

test("content shown to players never calls the game Paper-Fu", () => {
  const documents = [...filesUnder("content", /\.json$/), ...filesUnder("app/data", /\.json$/)].filter((path) => !path.split("/").includes("source"));
  assert.deepEqual(documents.flatMap((path) => jsonOffenders(path, JSON.parse(read(path)))), []);
});

test("each lore field kept for the owner's pass still holds its allowed words", () => {
  for (const [file, fields] of Object.entries(LORE)) {
    const strings = jsonStrings(JSON.parse(read(file)));
    for (const path of Object.keys(fields)) loreRemainder(file, path, strings.find((entry) => entry.path === path)?.text ?? "");
  }
});

test("the web manifest, the HTML pages and the store copy use Dojo Deckbuilder", () => {
  const manifest = JSON.parse(read("public/manifest.webmanifest"));
  assert.equal(manifest.name, "Dojo Deckbuilder");
  assert.deepEqual(jsonOffenders("public/manifest.webmanifest", manifest), []);
  const page = read("index.html").replace(/<!--[\s\S]*?-->/g, "");
  assert.match(page, /<title>Dojo Deckbuilder\b/);
  const pages = ["index.html", ...filesUnder("public", /\.html$/)];
  assert.deepEqual(pages.flatMap((path) => offenders(path, read(path).replace(/<!--[\s\S]*?-->/g, "").split("\n"))), []);
  for (const path of filesUnder("docs/store", /\.md$/)) assert.doesNotMatch(read(path), OLD_NAME, path);
});
