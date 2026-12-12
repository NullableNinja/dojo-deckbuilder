// Post-build check: the built page declares the cascade-layer order before any stylesheet, and every built CSS file
// opens with the same order, so no chunk can reorder the layers (scripts/lib/layer-order.mjs).
import { readdirSync, readFileSync } from "node:fs";
import { globalsLayerOrder, opensWithOrder, pageLayerProblem } from "../lib/layer-order.mjs";

const out = process.argv[2] ?? "dist";
const names = globalsLayerOrder();
const problems = [];
const page = pageLayerProblem(readFileSync(`${out}/index.html`, "utf8"), names);
if (page) problems.push(`${out}/index.html: ${page}`);
const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? walk(`${dir}/${entry.name}`) : [`${dir}/${entry.name}`]));
const sheets = walk(out).filter((file) => file.endsWith(".css"));
for (const file of sheets) if (!opensWithOrder(readFileSync(file, "utf8"), names)) problems.push(`${file}: does not open with the layer order`);
if (problems.length) { console.error(`Layer order check failed:\n  ${problems.join("\n  ")}`); process.exit(1); }
console.log(`layer order: ${names.join(" < ")} declared first in index.html and ${sheets.length} stylesheets`);
