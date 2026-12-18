#!/usr/bin/env node
// Art intake: turns PNG/JPEG masters dropped in the game's art folders into the WebP files the loaders find
// (import.meta.glob in app/cards/card-art.ts, app/story/story-assets.ts, app/mat/fighter-art.ts, app/mat/fighter-sprites.ts), then keeps
// each master under art-sources/<its repository path>. CI runs it on every push to main
// (.github/workflows/deploy-pages.yml), so an uploaded PNG goes live with no manual step.
//
//   npm run art:intake                              convert every waiting master
//   npm run art:intake -- --dry-run                 list what would be converted
//   npm run art:intake -- --commit-message <file>   also write "Art intake: N images" and the list to <file>
//
// ART_INTAKE_ROOT overrides the repository root (tests run it on a temporary folder).
//
// Rules:
// - Sizes match the shipped files: card art exactly 640x480 (WebP quality 78, as scripts/build-second-printing-art.py);
//   everything else is scaled down (never up) until it just covers the folder's box (content/additions/art/README.md),
//   WebP quality 82.
// - Alpha is kept for cards, portraits, sprites, stamps and pegs; other art keeps it only when the master has any.
// - Numbered sprite PNGs (sprites/NN-<pose>.png) convert like any other sprite: the loader reads the pose from the
//   name. (They used to ship as PNG, about 1 MB a pose; docs/art/sprite-audit-2026-12.md.)
// - Then every derived file is brought up to date (scripts/build/art-derived.mjs): the half-size and AVIF sprite twins,
//   the half-size card art and the portrait thumbnails phones draw, each remade when its WebP changes and removed when
//   its WebP is gone.
// - A master is moved to art-sources/<same path>; an older, different master already there is archived first as
//   <name>.<first 8 hex of its sha256>.<ext>. A WebP without a master is never touched. A second run finds nothing.
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, extname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { convertAll, shortHash } from "./art-convert.mjs";
import { makeDerived } from "./art-derived.mjs";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const MASTER = /\.(png|jpe?g)$/i;
const STORY_KINDS = { covers: [720, 1080], boards: [1080, 1920], backdrops: [1080, 1920], events: [1080, 720], vignettes: [1080, 720], stamps: [400, 400], pegs: [320, 440] };
const ALPHA_STORY_KINDS = new Set(["stamps", "pegs"]);

/**
 * The drop folders and what each master becomes. `match` takes a repository-relative path (forward slashes);
 * `box` is [width, height]; `fit` is "exact" (cover and centre-crop) or "cover" (scale down to just cover the box).
 */
export const INTAKE_RULES = Object.freeze([
  { kind: "card art", match: /^app\/assets\/editions\/second-printing\/[^/]+$/, box: [640, 480], fit: "exact", alpha: true, quality: 78 },
  { kind: "fighter portrait", match: /^(app\/assets\/fighters|content\/additions\/fighters)\/[^/]+\/portrait\.[^/.]+$/, box: [720, 1080], fit: "cover", alpha: true, quality: 82 },
  { kind: "fighter sprite", match: /^(app\/assets\/fighters|content\/additions\/fighters)\/[^/]+\/sprites\/[^/]+$/, box: [1147, 1372], fit: "cover", alpha: true, quality: 82 },
  { kind: "location backdrop", match: /^app\/assets\/locations\/backdrops\/[^/]+$/, box: [1672, 941], fit: "cover", alpha: false, quality: 82 },
  { kind: "chapter illustration", match: /^app\/assets\/story\/campaigns\/.+$/, box: [1920, 1080], fit: "cover", alpha: false, quality: 82 },
  ...Object.entries(STORY_KINDS).map(([kind, box]) => ({ kind: `Story ${kind}`, match: new RegExp(`^app/assets/story/${kind}/[^/]+$`), box, fit: "cover", alpha: ALPHA_STORY_KINDS.has(kind), quality: 82 })),
]);

const DROP_ROOTS = ["app/assets/editions/second-printing", "app/assets/fighters", "app/assets/locations/backdrops", "app/assets/story", "content/additions/fighters"];

/** The rule for a repository-relative path when it is a master waiting for the intake, else null. */
export function intakeRuleFor(rel) {
  const path = rel.split(sep).join("/");
  if (!MASTER.test(path)) return null;
  return INTAKE_RULES.find((rule) => rule.match.test(path)) ?? null;
}

function* filesUnder(dir) {
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* filesUnder(path);
    else yield path;
  }
}

/** Every waiting master under root, with its rule and the WebP and archive paths (all repository-relative). */
export function findMasters(root = REPO) {
  const jobs = [];
  for (const dropRoot of DROP_ROOTS) {
    for (const path of filesUnder(join(root, dropRoot))) {
      const rel = relative(root, path).split(sep).join("/");
      const rule = intakeRuleFor(rel);
      if (!rule) continue;
      const webp = `${dirname(rel)}/${basename(rel, extname(rel)).toLowerCase()}.webp`;
      jobs.push({ rel, rule, webp, archive: `art-sources/${rel}` });
    }
  }
  return jobs;
}


/** Moves the master to art-sources/, archiving a different master already there. Returns the archived path, if any. */
function keepMaster(root, { rel, archive }) {
  const source = join(root, rel);
  const target = join(root, archive);
  mkdirSync(dirname(target), { recursive: true });
  let archived = null;
  if (existsSync(target)) {
    if (readFileSync(target).equals(readFileSync(source))) {
      rmSync(source);
      return null;
    }
    const ext = extname(archive);
    archived = `${archive.slice(0, -ext.length)}.${shortHash(target)}${ext}`;
    if (!existsSync(join(root, archived))) renameSync(target, join(root, archived));
  }
  renameSync(source, target);
  return archived;
}

/** Converts every waiting master under root, then brings every derived file up to date. Returns one record per master. */
export function runIntake({ root = process.env.ART_INTAKE_ROOT || REPO, dryRun = false, onDerived = () => {} } = {}) {
  const jobs = findMasters(root);
  if (dryRun) return jobs.map((job) => ({ ...job, size: null }));
  const results = convertAll(root, jobs);
  const records = jobs.map((job, index) => ({ ...job, size: results[index].size, alpha: results[index].alpha, archived: keepMaster(root, job) }));
  for (const derived of makeDerived(root)) onDerived(derived);
  return records;
}

/** "Art intake: N images[, M derived files]" and one line per file, for the commit CI makes. */
export function commitMessage(records, derived = []) {
  const lines = records.map(({ rel, webp, size }) => `- ${webp}${size ? ` (${size[0]}x${size[1]})` : ""} from ${basename(rel)}`);
  const made = derived.map(({ out }) => `- ${out}`);
  const title = `Art intake: ${records.length} image${records.length === 1 ? "" : "s"}${derived.length ? `, ${derived.length} derived file${derived.length === 1 ? "" : "s"}` : ""}`;
  return `${title}\n\n${[...lines, ...made].join("\n")}\n`;
}

function main(argv) {
  const dryRun = argv.includes("--dry-run");
  const messageAt = argv.indexOf("--commit-message");
  const derived = [];
  const records = runIntake({ dryRun, onDerived: (file) => { derived.push(file); console.log(`${file.kind} ${file.out} (${file.size[0]}x${file.size[1]})`); } });
  for (const { rel, webp, size, archived } of records) {
    console.log(`${dryRun ? "would convert" : "converted"} ${rel} -> ${webp}${size ? ` (${size[0]}x${size[1]})` : ""}${archived ? `; older master kept as ${archived}` : ""}`);
  }
  console.log(`Art intake: ${records.length} image${records.length === 1 ? "" : "s"}${dryRun ? " waiting" : " converted"}${derived.length ? `, ${derived.length} derived file${derived.length === 1 ? "" : "s"} made` : ""}.`);
  // The deploy commits whatever changed under app/assets with this message, so it is written whenever anything was made.
  if (messageAt >= 0 && (records.length || derived.length) && !dryRun) writeFileSync(argv[messageAt + 1], commitMessage(records, derived));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
