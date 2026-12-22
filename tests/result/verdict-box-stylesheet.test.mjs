// Every component that draws the `.qr-verdict` box reaches, through its own static imports, a stylesheet that defines
// it (lead review of #370): the Fundamentals exam and Classic Story chapter verdicts lost their box when the mat's result
// stopped importing the whole Quarterly Review page, the only module that had brought the rule in. The rule stays
// unlayered, as it was in quarterly-review.css, so it still wins over the result sheet's layered quiet-line rule
// (`.mr-verdict > section`, app/result/match-result.css) and the box looks as it did on main.
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const read = (file) => readFileSync(file, "utf8");
const walk = (dir) => readdirSync(dir).flatMap((name) => { const path = join(dir, name); return statSync(path).isDirectory() ? walk(path) : [path]; });

/** A relative import as the file it names (Vite resolves extensionless imports to .tsx or .ts). */
function resolveImport(from, specifier) {
  const base = resolve(dirname(from), specifier);
  return [base, `${base}.tsx`, `${base}.ts`].find((path) => existsSync(path) && statSync(path).isFile()) ?? null;
}

/** Every file `entry` reaches by static relative imports (type-only imports load nothing, so they are skipped). */
function reachable(entry) {
  const seen = new Set([entry]);
  for (const file of seen) {
    if (!/\.tsx?$/.test(file)) continue;
    for (const [, typeOnly, specifier] of read(file).matchAll(/^import\s+(type\s+)?(?:[^"';]*?from\s+)?["'](\.{1,2}\/[^"']+)["']/gm)) {
      const target = !typeOnly && resolveImport(file, specifier);
      if (target) seen.add(target);
    }
  }
  return seen;
}

/** Whether a stylesheet defines `.qr-verdict { … }` outside any @layer block. */
function definesUnlayered(css) {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, "");
  let depth = 0, layerDepth = null;
  for (let at = 0; at < text.length; at += 1) {
    if (text.startsWith("@layer", at) && /^@layer[^;{]*\{/.test(text.slice(at))) layerDepth ??= depth;
    if (text[at] === "{") depth += 1;
    else if (text[at] === "}") { depth -= 1; if (layerDepth !== null && depth === layerDepth) layerDepth = null; }
    else if (layerDepth === null && depth === 0 && /^\.qr-verdict\s*\{/.test(text.slice(at))) return true;
  }
  return false;
}

const drawers = walk(join(ROOT, "app")).filter((file) => /\.tsx$/.test(file) && /className="qr-verdict"/.test(read(file)));

test("the `.qr-verdict` box is drawn by the exam, the Story chapter and the review report", () => {
  assert.deepEqual(drawers.map((file) => relative(ROOT, file)).sort(), ["app/result/exam-verdict.tsx", "app/story/classic-chapter-verdict.tsx", "app/today/quarterly-review-panel.tsx"]);
});

for (const file of drawers) {
  test(`${relative(ROOT, file)} reaches a stylesheet that defines .qr-verdict, unlayered`, () => {
    const sheets = [...reachable(file)].filter((path) => path.endsWith(".css") && definesUnlayered(read(path)));
    assert.ok(sheets.length > 0, `${relative(ROOT, file)} draws .qr-verdict but no stylesheet it imports defines it`);
  });
}
