#!/usr/bin/env node
// Compares two folders of screenshots from `npm run shots` (scripts/probes/shots.mjs), pixel for pixel: the "before"
// and "after" of a change that should not move anything (a refactor), or two runs of the same build (to prove the
// harness is deterministic). For each PNG in both folders it reports how many pixels differ and the box they sit in,
// and writes a diff image (changed pixels in red over a faded copy) for every pair that differs.
//
//   npm run shots -- --routes home,cards --out shots/before        (on the old code)
//   npm run shots -- --routes home,cards --out shots/after         (on the new code)
//   npm run shots:compare -- shots/before shots/after [--diff shots/diff] [--tolerance 0]
//
// --tolerance N: how far a colour channel may move (0-255) before the pixel counts as changed (default 0).
// Exits 1 when any pair differs, a size changed, or a shot is in only one folder.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { loadPlaywright } from "../measure/perf-audit.mjs";

/** Pixel comparison inside the browser: both images drawn on canvases, compared channel by channel. */
const COMPARE = async ({ before, after, tolerance }) => {
  const load = (data) => new Promise((done, fail) => { const image = new Image(); image.onload = () => done(image); image.onerror = () => fail(new Error("unreadable PNG")); image.src = `data:image/png;base64,${data}`; });
  const [a, b] = await Promise.all([load(before), load(after)]);
  if (a.width !== b.width || a.height !== b.height) return { sizeChanged: `${a.width}x${a.height} -> ${b.width}x${b.height}` };
  const pixels = (image) => { const canvas = new OffscreenCanvas(image.width, image.height); const context = canvas.getContext("2d"); context.drawImage(image, 0, 0); return context.getImageData(0, 0, image.width, image.height); };
  const [pa, pb] = [pixels(a), pixels(b)];
  const diff = new ImageData(a.width, a.height);
  let changed = 0; let box = null;
  for (let index = 0; index < pa.data.length; index += 4) {
    const moved = [0, 1, 2, 3].some((channel) => Math.abs(pa.data[index + channel] - pb.data[index + channel]) > tolerance);
    const pixel = index / 4; const x = pixel % a.width; const y = Math.floor(pixel / a.width);
    if (moved) {
      changed += 1;
      box = box ? { left: Math.min(box.left, x), top: Math.min(box.top, y), right: Math.max(box.right, x), bottom: Math.max(box.bottom, y) } : { left: x, top: y, right: x, bottom: y };
      diff.data.set([255, 0, 0, 255], index);
    } else {
      const grey = Math.round((pa.data[index] + pa.data[index + 1] + pa.data[index + 2]) / 3);
      diff.data.set([grey, grey, grey, 60], index);
    }
  }
  if (!changed) return { changed, total: a.width * a.height };
  const canvas = new OffscreenCanvas(a.width, a.height);
  canvas.getContext("2d").putImageData(diff, 0, 0);
  const blob = await canvas.convertToBlob({ type: "image/png" });
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = ""; for (const byte of bytes) binary += String.fromCharCode(byte);
  return { changed, total: a.width * a.height, box, diff: btoa(binary) };
};

export function parseArgs(argv) {
  const opts = { folders: [], diff: null, tolerance: 0 };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--diff") opts.diff = argv[++index];
    else if (arg === "--tolerance") opts.tolerance = Number(argv[++index]);
    else if (arg.startsWith("--")) throw new Error(`Unknown option ${arg}`);
    else opts.folders.push(arg);
  }
  if (opts.folders.length !== 2) throw new Error("Name two folders: shots-compare <before> <after>");
  if (!(opts.tolerance >= 0 && opts.tolerance <= 255)) throw new Error("--tolerance is 0 to 255");
  return opts;
}

/** Each shot's recorded duel in a folder's shots.json (written by npm run shots), by file name; empty for an older run without one. */
function duels(folder) {
  const file = join(folder, "shots.json");
  if (!existsSync(file)) return new Map();
  return new Map(JSON.parse(readFileSync(file, "utf8")).map((shot) => [shot.file, shot.duel]));
}

/** Why a differing shot differs, when its duel dealt another seed or hand on the two runs; "" when the deal was the same. */
export function dealNote(before, after) {
  if (!before || !after) return "";
  const show = (duel) => `seed ${duel.seed ?? "none"}, hand ${duel.hand.join(" / ") || "none"}`;
  return before.seed === after.seed && before.hand.join("|") === after.hand.join("|") ? "" : ` (the duel dealt differently: ${show(before)} vs ${show(after)})`;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const [before, after] = opts.folders.map((folder) => resolve(folder));
  const diffDir = resolve(opts.diff ?? join(after, "..", `${after.split("/").at(-1)}-diff`));
  const pngs = (folder) => new Set(readdirSync(folder).filter((name) => name.endsWith(".png")));
  const [a, b] = [pngs(before), pngs(after)];
  const problems = [...a].filter((name) => !b.has(name)).map((name) => `${name}: only in ${before}`).concat([...b].filter((name) => !a.has(name)).map((name) => `${name}: only in ${after}`));
  const [dealtBefore, dealtAfter] = [duels(before), duels(after)];
  const deal = (name) => dealNote(dealtBefore.get(name), dealtAfter.get(name));
  const browser = await loadPlaywright().chromium.launch();
  const page = await browser.newPage();
  let same = 0;
  try {
    for (const name of [...a].filter((entry) => b.has(entry)).sort()) {
      const result = await page.evaluate(COMPARE, { before: readFileSync(join(before, name)).toString("base64"), after: readFileSync(join(after, name)).toString("base64"), tolerance: opts.tolerance });
      if (result.sizeChanged) { problems.push(`${name}: size ${result.sizeChanged}${deal(name)}`); continue; }
      if (!result.changed) { same += 1; continue; }
      mkdirSync(diffDir, { recursive: true });
      writeFileSync(join(diffDir, name), Buffer.from(result.diff, "base64"));
      const { left, top, right, bottom } = result.box;
      problems.push(`${name}: ${result.changed} of ${result.total} pixels differ, in ${right - left + 1}x${bottom - top + 1} at ${left},${top}${deal(name)}`);
    }
  } finally {
    await browser.close();
  }
  for (const line of problems) console.log(`✗ ${line}`);
  console.log(`${same} identical, ${problems.length} different${problems.length ? `; diff images in ${diffDir}` : ""}`);
  if (problems.length) process.exit(1);
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(new URL(import.meta.url).pathname)) main().catch((error) => { console.error(error.message ?? error); process.exit(1); });
