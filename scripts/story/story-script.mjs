// Markdown scripts for Story Packages (framework §2.4, SM2-109): a writer may deliver a chapter's script as
// `script.md`, screenplay style; this converts it to the `script.json` the game reads, or writes a `script.md` from an
// existing `script.json` to start from. Names resolve through the package's aliases, content/story/speakers.json and
// the fighters' full names (engine/story/script-md.mjs).
//   npm run story:script -- <package id | chapter folder>            script.md -> script.json
//   npm run story:script -- <package id | chapter folder> --to-md    script.json -> script.md
//   npm run story:script -- <package id | chapter folder> --check    exits 1 when a script.json is out of date
// npm run story:check runs the --check part for every package, so a script.md and its script.json never drift apart.
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { nameResolver, parseScriptMd, renderScriptMd } from "../../engine/story/script-md.mjs";
import { isDeepStrictEqual } from "node:util";
import { PACKAGES_DIR, loadRefs } from "../lib/story-package-fs.mjs";

const readJson = (path) => JSON.parse(readFileSync(path, "utf8"));
const jsonText = (value) => `${JSON.stringify(value, null, 2)}\n`;

/** Who can speak in a package's scripts: its aliases, the cast registry and every fighter, by id and full name. */
export function scriptNames(packageDir, root = ".") {
  const aliases = readJson(join(packageDir, "package.json")).aliases ?? {};
  const registry = readJson(join(root, "content/story/speakers.json")).speakers ?? [];
  const fighters = readJson(join(root, "app/data/cards.json")).cards.filter((card) => card.cardType === "Character").map((card) => ({ id: card.catalogId, name: card.name }));
  const byId = new Map(Object.entries(aliases).map(([alias, id]) => [id, alias]));
  const { speakers, fighters: fighterIds } = loadRefs(root);
  return { resolve: nameResolver({ aliases, speakers: [...registry, ...fighters], ids: [...speakers, ...fighterIds] }), nameOf: (id) => byId.get(id) ?? id };
}

/** Whether a chapter's script.json holds the same script (formatting aside). */
const sameScript = (file, script) => existsSync(file) && isDeepStrictEqual(readJson(file), script);

/** The chapter folders a target names: one chapter folder, or every chapter of a package (by id or folder). */
function chapterDirs(target, root) {
  const packageDir = existsSync(join(target, "package.json")) ? target : existsSync(join(root, PACKAGES_DIR, target, "package.json")) ? join(root, PACKAGES_DIR, target) : null;
  if (packageDir) return { packageDir, chapters: readdirSync(join(packageDir, "chapters")).sort().map((id) => join(packageDir, "chapters", id)) };
  if (existsSync(join(target, "chapter.json"))) return { packageDir: join(target, "../..", "../.."), chapters: [target] };
  throw new Error(`${target} is not a package id, a package folder or a chapter folder.`);
}

/**
 * Checks a package's Markdown scripts: each `script.md` parses (unknown speakers named with the closest match) and
 * its `script.json` is the same script. Returns `{ errors, warnings, scripts }` with paths in each line.
 */
export function checkScriptMds(packageDir, root = ".") {
  const errors = [];
  const warnings = [];
  let scripts = 0;
  const names = scriptNames(packageDir, root);
  for (const dir of readdirSync(join(packageDir, "chapters")).sort().map((id) => join(packageDir, "chapters", id))) {
    const md = join(dir, "script.md");
    if (!existsSync(md)) continue;
    scripts += 1;
    const { script, problems, warnings: long } = parseScriptMd(readFileSync(md, "utf8"), { resolve: names.resolve });
    for (const problem of problems) errors.push(`${md} ${problem}`);
    for (const warning of long) warnings.push(`${md} ${warning}`);
    const json = join(dir, "script.json");
    if (!problems.length && !sameScript(json, script)) errors.push(`${json} is out of date with script.md: run npm run story:script -- ${dir}`);
  }
  return { errors, warnings, scripts };
}

function main(args) {
  const target = args.find((arg) => !arg.startsWith("--"));
  if (!target) { console.log("Usage: npm run story:script -- <package id | chapter folder> [--to-md | --check]"); return 1; }
  const { packageDir, chapters } = chapterDirs(target, ".");
  const names = scriptNames(packageDir, ".");
  let failed = false;
  for (const dir of chapters) {
    const md = join(dir, "script.md");
    const json = join(dir, "script.json");
    if (args.includes("--to-md")) {
      if (!existsSync(json)) continue;
      writeFileSync(md, renderScriptMd(readJson(json), { nameOf: names.nameOf }));
      console.log(`wrote ${md}`);
      continue;
    }
    if (!existsSync(md)) continue;
    const { script, problems, warnings } = parseScriptMd(readFileSync(md, "utf8"), { resolve: names.resolve });
    for (const line of problems) console.log(`error ${md} ${line}`);
    for (const line of warnings) console.log(`warning ${md} ${line}`);
    if (problems.length) { failed = true; continue; }
    if (args.includes("--check")) {
      if (!sameScript(json, script)) { console.log(`error ${json} is out of date with script.md`); failed = true; }
      continue;
    }
    writeFileSync(json, jsonText(script));
    console.log(`wrote ${json} (${Object.keys(script.scenes).length} scenes)`);
  }
  return failed ? 1 : 0;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = main(process.argv.slice(2));
