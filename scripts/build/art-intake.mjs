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
// - Every fighter sprite WebP also gets a half-size twin in sprites/half/ (574x686), which phones load instead
//   (app/mat/sprite-size.ts, the fighter-sprite-sizes plugin in vite.config.ts). A twin is made once, when missing.
// - A master is moved to art-sources/<same path>; an older, different master already there is archived first as
//   <name>.<first 8 hex of its sha256>.<ext>. A WebP without a master is never touched. A second run finds nothing.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, extname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const MASTER = /\.(png|jpe?g)$/i;
const SPRITE_WEBP = /^(app\/assets\/fighters|content\/additions\/fighters)\/[^/]+\/sprites\/[^/]+\.webp$/;
/** The half-size twin of a fighter sprite: half the sprite canvas, the size every phone mat needs or less. */
export const HALF_SPRITE = { box: [574, 686], quality: 82, method: 4, folder: "half" };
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

const SPRITE_ROOTS = ["app/assets/fighters", "content/additions/fighters"];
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

// The conversion itself runs in Pillow (the library scripts/build-second-printing-art.py already uses), one process
// for the whole batch. It reads a JSON list of jobs on stdin and prints one JSON line per job.
const CONVERTER = String.raw`
import json, sys
from PIL import Image
for job in json.load(sys.stdin):
    image = Image.open(job["src"])
    image.load()
    has_alpha = image.mode in ("RGBA", "LA", "PA") or (image.mode == "P" and "transparency" in image.info)
    image = image.convert("RGBA")
    keep_alpha = job["alpha"] or (has_alpha and image.getchannel("A").getextrema()[0] < 255)
    bw, bh = job["box"]
    w, h = image.size
    if job["fit"] == "exact":
        scale = max(bw / w, bh / h)
        sw, sh = max(bw, round(w * scale)), max(bh, round(h * scale))
        image = image.resize((sw, sh), Image.LANCZOS)
        left, top = (sw - bw) // 2, (sh - bh) // 2
        image = image.crop((left, top, left + bw, top + bh))
    elif job["fit"] == "contain":
        scale = min(1.0, bw / w, bh / h)
        if scale < 1.0:
            image = image.resize((max(1, round(w * scale)), max(1, round(h * scale))), Image.LANCZOS)
    else:
        scale = min(1.0, max(bw / w, bh / h))
        if scale < 1.0:
            image = image.resize((max(1, round(w * scale)), max(1, round(h * scale))), Image.LANCZOS)
    if not keep_alpha:
        image = image.convert("RGB")
    image.save(job["dst"], "WEBP", quality=job["quality"], method=job.get("method", 6))
    print(json.dumps({"dst": job["dst"], "size": list(image.size), "alpha": keep_alpha}))
`;

function convertAll(root, jobs) {
  if (!jobs.length) return [];
  const input = JSON.stringify(jobs.map(({ rel, webp, rule }) => ({ src: join(root, rel), dst: join(root, webp), box: rule.box, fit: rule.fit, alpha: rule.alpha, quality: rule.quality, method: rule.method })));
  const python = process.env.PYTHON || "python3";
  const output = execFileSync(python, ["-I", "-c", CONVERTER], { input, encoding: "utf8", stdio: ["pipe", "pipe", "inherit"] });
  return output.trim().split("\n").map((line) => JSON.parse(line));
}

const shortHash = (path) => createHash("sha256").update(readFileSync(path)).digest("hex").slice(0, 8);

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

/** Fighter sprite WebPs (repository-relative) that have no half-size twin yet, with the twin's path. */
export function missingHalves(root = REPO) {
  const jobs = [];
  for (const spriteRoot of SPRITE_ROOTS) {
    for (const path of filesUnder(join(root, spriteRoot))) {
      const rel = relative(root, path).split(sep).join("/");
      if (!SPRITE_WEBP.test(rel)) continue;
      const half = `${dirname(rel)}/${HALF_SPRITE.folder}/${basename(rel)}`;
      if (!existsSync(join(root, half))) jobs.push({ rel, half });
    }
  }
  return jobs;
}

/** Makes the missing half-size twins (scaled down to fit HALF_SPRITE.box, alpha kept). Returns one record per twin. */
export function halfSprites(root = process.env.ART_INTAKE_ROOT || REPO) {
  const jobs = missingHalves(root);
  for (const { half } of jobs) mkdirSync(dirname(join(root, half)), { recursive: true });
  const results = convertAll(root, jobs.map(({ rel, half }) => ({ rel, webp: half, rule: { box: HALF_SPRITE.box, fit: "contain", alpha: true, quality: HALF_SPRITE.quality, method: HALF_SPRITE.method } })));
  return jobs.map((job, index) => ({ ...job, size: results[index].size }));
}

/** Converts every waiting master under root, then makes any missing half-size sprite twins. Returns one record per master. */
export function runIntake({ root = process.env.ART_INTAKE_ROOT || REPO, dryRun = false, onHalf = () => {} } = {}) {
  const jobs = findMasters(root);
  if (dryRun) return jobs.map((job) => ({ ...job, size: null }));
  const results = convertAll(root, jobs);
  const records = jobs.map((job, index) => ({ ...job, size: results[index].size, alpha: results[index].alpha, archived: keepMaster(root, job) }));
  for (const half of halfSprites(root)) onHalf(half);
  return records;
}

/** "Art intake: N images" and one line per image, for the commit CI makes. */
export function commitMessage(records) {
  const lines = records.map(({ rel, webp, size }) => `- ${webp}${size ? ` (${size[0]}x${size[1]})` : ""} from ${basename(rel)}`);
  return `Art intake: ${records.length} image${records.length === 1 ? "" : "s"}\n\n${lines.join("\n")}\n`;
}

function main(argv) {
  const dryRun = argv.includes("--dry-run");
  const messageAt = argv.indexOf("--commit-message");
  let halves = 0;
  const records = runIntake({ dryRun, onHalf: ({ half, size }) => { halves += 1; console.log(`half-size twin ${half} (${size[0]}x${size[1]})`); } });
  for (const { rel, webp, size, archived } of records) {
    console.log(`${dryRun ? "would convert" : "converted"} ${rel} -> ${webp}${size ? ` (${size[0]}x${size[1]})` : ""}${archived ? `; older master kept as ${archived}` : ""}`);
  }
  console.log(`Art intake: ${records.length} image${records.length === 1 ? "" : "s"}${dryRun ? " waiting" : " converted"}${halves ? `, ${halves} half-size sprite twin${halves === 1 ? "" : "s"} made` : ""}.`);
  if (messageAt >= 0 && records.length && !dryRun) writeFileSync(argv[messageAt + 1], commitMessage(records));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
