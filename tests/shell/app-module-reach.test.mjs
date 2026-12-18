// Every module under app/ and src/ is reachable from an entry page's module scripts (index.html, plus the dev pages at the
// repo root), so nothing half built sits in the tree unseen (docs/qa/missing-functionality-2026-12.md). The walk follows
// static imports, re-exports, dynamic import(), workers (new URL(…, import.meta.url)) and CSS @import. A file that is
// built but deliberately dormant is listed in DORMANT with the inventory row that owns it; a new orphan fails here until
// it is wired in or removed.
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const SOURCE = /\.(tsx?|mjs|js|css)$/;
const TYPES_ONLY = /\.d\.ts$/;

/** Built on purpose but not mounted yet: each names its row in docs/qa/missing-functionality-2026-12.md. */
const DORMANT = new Map([
  ["app/platform/cloud-ghost-report.tsx", "MF-03: community ghosts are built but never fetched"],
  ["app/platform/cloud-ghost-report.css", "MF-03: the Report button's styles"],
  ["app/ui/progress-tracker.ts", "MF-07: the clean-code lane's shared progress shape, adopted folder by folder"],
  ["app/story/classic-story-data.ts", "MF-08: retired Classic Story data the Story tests still read"],
]);

/** Repo-relative paths of every source file under the given folders. */
function sourceFiles(folders) {
  const files = [];
  const walk = (dir) => {
    for (const entry of readdirSync(join(ROOT, dir), { withFileTypes: true })) {
      const path = `${dir}/${entry.name}`;
      if (entry.isDirectory()) walk(path);
      else if (SOURCE.test(entry.name) && !TYPES_ONLY.test(entry.name)) files.push(path);
    }
  };
  folders.forEach(walk);
  return files;
}

/** The import specifiers one file names: static, re-export, side-effect, dynamic, worker URL and CSS @import. */
export function specifiersOf(text, isCss) {
  const patterns = isCss
    ? [/@import\s+(?:url\()?["']([^"']+)["']/g]
    : [/\bfrom\s+["']([^"']+)["']/g, /\bimport\s+["']([^"']+)["']/g, /\bimport\(\s*["']([^"']+)["']\s*\)/g, /\bnew URL\(\s*["']([^"']+)["']\s*,\s*import\.meta\.url/g];
  return patterns.flatMap((pattern) => [...text.matchAll(pattern)].map((match) => match[1]));
}

/** A specifier as a repo file, or null for a package, an asset or data the walk does not follow. */
function resolveSpecifier(from, specifier) {
  let base;
  if (specifier.startsWith("#drop-ins/")) base = join(ROOT, "app/drop-ins", specifier.slice("#drop-ins/".length));
  else if (specifier.startsWith(".")) base = resolve(ROOT, dirname(from), specifier.split("?")[0]);
  else if (specifier.startsWith("/")) base = join(ROOT, specifier);
  else return null;
  const candidates = [base, `${base}.ts`, `${base}.tsx`, `${base}.mjs`, `${base}.js`, join(base, "index.ts"), join(base, "index.tsx")];
  const found = candidates.find((path) => existsSync(path) && statSync(path).isFile());
  return found && SOURCE.test(found) ? relative(ROOT, found).split("\\").join("/") : null;
}

/** The module scripts the root HTML pages load: index.html (the game) and the dev pages beside it. */
function entryScripts() {
  const pages = readdirSync(ROOT).filter((name) => name.endsWith(".html"));
  assert.ok(pages.includes("index.html"), "the game's page is index.html");
  return pages.flatMap((page) => [...readFileSync(join(ROOT, page), "utf8").matchAll(/<script[^>]+type="module"[^>]+src="\/([^"]+)"/g)].map((match) => match[1]));
}

/** Every file reachable from the entry pages' module scripts. */
function reachable() {
  const entries = entryScripts();
  assert.ok(entries.includes("src/main.tsx"), "index.html loads src/main.tsx");
  const seen = new Set();
  const queue = [...entries];
  while (queue.length) {
    const file = queue.pop();
    if (seen.has(file)) continue;
    seen.add(file);
    const text = readFileSync(join(ROOT, file), "utf8");
    for (const specifier of specifiersOf(text, file.endsWith(".css"))) {
      const target = resolveSpecifier(file, specifier);
      if (target && !seen.has(target)) queue.push(target);
    }
  }
  return seen;
}

test("every app/ and src/ module is reachable from an entry page, or listed as dormant with its inventory row", () => {
  const reached = reachable();
  const orphans = sourceFiles(["app", "src"]).filter((file) => !reached.has(file) && !DORMANT.has(file));
  assert.deepEqual(orphans, [], `Wire these in or remove them (or list one in DORMANT with its row in docs/qa/missing-functionality-2026-12.md):\n${orphans.join("\n")}`);
});

test("a dormant file is still unreached: once it is wired in, its DORMANT line goes", () => {
  const reached = reachable();
  for (const [file, reason] of DORMANT) {
    assert.ok(existsSync(join(ROOT, file)), `${file} (${reason}) no longer exists; drop its DORMANT line`);
    assert.ok(!reached.has(file), `${file} is reachable now; drop its DORMANT line (${reason})`);
  }
});

test("the walk reads every kind of import the app uses", () => {
  const ts = `import a from "./a.ts";\nimport "./b.css";\nexport { c } from "./c";\nconst d = () => import("./d.tsx");\nimport type { E } from "./e.ts";\nnew Worker(new URL("./f.worker.ts", import.meta.url));`;
  assert.deepEqual(specifiersOf(ts, false).sort(), ["./a.ts", "./b.css", "./c", "./d.tsx", "./e.ts", "./f.worker.ts"]);
  assert.deepEqual(specifiersOf(`@import "./tokens.css";\n@import url("./x.css");`, true), ["./tokens.css", "./x.css"]);
});
