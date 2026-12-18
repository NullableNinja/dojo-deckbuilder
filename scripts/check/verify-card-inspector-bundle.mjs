// The build's Card Inspector guard (run by `npm run build`): every chunk that loads the Card Inspector, lazily
// (`import(...).then(m => ({ default: m.CardInspector }))`) or by a static named import, must point at a chunk of the
// build that exports CardInspector. A mismatch crashes Quick Duel and the Card Library with React error #306. A build
// where no chunk loads it at all fails too: the guard must never pass with nothing checked.
//
//   node scripts/check/verify-card-inspector-bundle.mjs [assets-dir]   (default dist/assets)
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const LAZY = /import\(`\.\/([^`]+\.js)`\)\.then\(([$\w]+)=>\(\{default:\2\.CardInspector\}\)\)/g;
const STATIC = /import\{[^}]*\bCardInspector\b[^}]*\}from"\.\/([^"]+\.js)"/g;
const EXPORTS = /export\{[^}]*\bas CardInspector\b[^}]*\}/s;

/** Checks every Card Inspector loader in `chunks` ({ name, source }); returns "loader -> target" lines, or throws. */
export function certifyCardInspector(chunks) {
  const byName = new Map(chunks.map((chunk) => [chunk.name, chunk.source]));
  const verified = [];
  for (const { name, source } of chunks) {
    if (!source.includes("CardInspector")) continue;
    const targets = [...source.matchAll(LAZY), ...source.matchAll(STATIC)].map((match) => match[1]);
    if (!targets.length && !EXPORTS.test(source)) throw new Error(`${name} mentions CardInspector but no loader the guard can read: inspect the production bundle before shipping.`);
    for (const target of targets) {
      if (!byName.has(target)) throw new Error(`${name} resolves CardInspector from ${target}, which is not in the build.`);
      if (!EXPORTS.test(byName.get(target))) throw new Error(`${name} resolves CardInspector from ${target}, which does not export it. This would crash with React error #306.`);
      verified.push(`${name} -> ${target}`);
    }
  }
  if (!verified.length) throw new Error("no chunk lazy-loads the Card Inspector: the guard checked nothing. Find where the build loads it now.");
  return verified;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
  const assetsDir = path.resolve(process.argv[2] ?? path.join(root, "dist", "assets"));
  const chunks = readdirSync(assetsDir).filter((name) => name.endsWith(".js")).map((name) => ({ name, source: readFileSync(path.join(assetsDir, name), "utf8") }));
  for (const line of certifyCardInspector(chunks)) console.log(`[card-inspector-bundle] verified ${line} exports CardInspector`);
}
