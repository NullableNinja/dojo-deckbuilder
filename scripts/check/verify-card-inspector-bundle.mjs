// A build check: Play setup's lazy import of the Card Inspector must resolve to a chunk that really exports
// CardInspector; a mismatch after a bundler change would crash Quick Duel the moment a card is opened.
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const assetsDir = path.join(root, "dist", "assets");
const assetNames = await readdir(assetsDir);
// The bundler may also name a shared chunk after the playtest page (two playtest-*.js files): certify the one that
// loads the Card Inspector, so the check never passes by reading the wrong file.
const playtestNames = assetNames.filter((name) => /^play-setup-.*\.js$/.test(name));

if (!playtestNames.length) {
  throw new Error("Card Inspector bundle certification could not find the generated playtest chunk.");
}

const playtestChunks = await Promise.all(playtestNames.map(async (name) => ({ name, source: await readFile(path.join(assetsDir, name), "utf8") })));
const { name: playtestName, source: playtestSource } = playtestChunks.find((chunk) => chunk.source.includes("CardInspector")) ?? playtestChunks[0];
const lazyResolver = playtestSource.match(/import\(`\.\/([^`]+\.js)`\)\.then\(([$\w]+)=>\(\{default:\2\.CardInspector\}\)\)/);

if (!lazyResolver) {
  if (playtestSource.includes("CardInspector")) {
    throw new Error("CardInspector still appears in the generated playtest chunk, but its lazy resolver shape changed. Inspect the production bundle before shipping.");
  }
  console.log("[card-inspector-bundle] CardInspector is no longer lazy-loaded by the playtest chunk; no export bridge is required.");
  process.exit(0);
}

const targetName = lazyResolver[1];
const targetPath = path.join(assetsDir, targetName);
const targetSource = await readFile(targetPath, "utf8");
const exportsCardInspector = /export\{[^}]*\bas CardInspector\b[^}]*\}/s.test(targetSource);

if (!exportsCardInspector) {
  throw new Error(
    `Generated ${playtestName} resolves CardInspector from ${targetName}, but ${targetName} does not export CardInspector. This would crash Quick Duel with React error #306.`,
  );
}

console.log(`[card-inspector-bundle] verified ${playtestName} -> ${targetName} exports CardInspector`);
