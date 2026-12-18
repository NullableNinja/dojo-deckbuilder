// Derived art: the smaller and AVIF siblings of the game's WebP art, made from the WebP by the art intake
// (scripts/build/art-intake.mjs, also on every push to main) and served beside it by the build
// (scripts/build/fighter-sprite-sizes.mjs). Nothing here is drawn or edited by hand: a derived file is remade when its
// source changes (the hash in its folder's sources.json differs) and removed when its source is gone.
//
// The kinds (docs/perf/mat-images-2026-12.md):
// - the half-size sprite twin (574x686), what every phone mat draws;
// - its AVIF copy, at the lowest quality that stays within 40.5 dB of the WebP twin over a light and a dark backdrop
//   (about 40% fewer bytes); a sprite no AVIF can shrink keeps the twin's own bytes under the AVIF name.
// Smaller copies of card art and portraits were tried and left out: drawn at fan or strip size they cannot stay within
// 40 dB of how the browser draws today's files, even lossless.
// A derived file lives in a subfolder of its source's folder (half/), below the folders the app's import.meta.glob
// patterns and the art counts read, so they never count it as art of its own.
import { closeSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync, readSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, extname, join, relative, sep } from "node:path";
import { convertAll, shortHash } from "./art-convert.mjs";

const FIGHTER_ROOTS = ["app/assets/fighters", "content/additions/fighters"];
const SPRITE = /^(app\/assets\/fighters|content\/additions\/fighters)\/[^/]+\/sprites\/[^/]+\.webp$/;

/**
 * Every kind of derived file, in the order they are made. `source` matches a repository-relative WebP; the file is made
 * at <source folder>/<folder>/<source name>.<format>, scaled down to fit `box` (never up), alpha kept; `suffix` is how
 * the build names it beside its source's built file. `reference` names an earlier kind whose file this one must match.
 */
export const DERIVED = Object.freeze([
  { kind: "half-size sprite twin", roots: FIGHTER_ROOTS, source: SPRITE, folder: "half", format: "webp", suffix: ".half.webp", box: [574, 686], quality: 82, method: 4 },
  { kind: "AVIF sprite twin", roots: FIGHTER_ROOTS, source: SPRITE, folder: "half", format: "avif", suffix: ".half.avif", box: [574, 686], qualities: [55, 60, 65, 70, 75, 80, 85, 90], psnr: 40.5, speed: 6, reference: "half-size sprite twin" },
]);

/** The repository path of a source's derived file of this kind. */
export const derivedPath = (kind, source) => `${dirname(source)}/${kind.folder}/${basename(source, extname(source))}.${kind.format}`;

/** Whether a repository path is a derived file the pipeline makes (so a content check leaves it to the pipeline). */
export function isDerivedFile(rel) {
  const path = rel.split(sep).join("/");
  return DERIVED.some((kind) => basename(dirname(path)) === kind.folder && path.endsWith(`.${kind.format}`) && kind.source.test(`${dirname(dirname(path))}/${basename(path, extname(path))}.webp`));
}

const SOURCES = "sources.json";
const readSources = (path) => (existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : {});

function* filesUnder(dir) {
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* filesUnder(path);
    else yield path;
  }
}

/** Whether a file really is a WebP ("RIFF" .... "WEBP"): anything else is not art to derive from, and is left alone. */
function isWebp(path) {
  const head = Buffer.alloc(12);
  const handle = openSync(path, "r");
  try { readSync(handle, head, 0, 12, 0); } finally { closeSync(handle); }
  return head.toString("latin1", 0, 4) === "RIFF" && head.toString("latin1", 8, 12) === "WEBP";
}

const repositoryPaths = (root, roots) => roots.flatMap((dir) => [...filesUnder(join(root, dir))].map((path) => relative(root, path).split(sep).join("/")));

/**
 * The derived files of one kind to (re)make and to remove under root: made when missing or when its source changed
 * since (the source's hash in sources.json, keyed by the derived file's name, differs); removed when its source is gone.
 */
export function staleDerived(kind, root) {
  const paths = repositoryPaths(root, kind.roots);
  const sources = paths.filter((rel) => kind.source.test(rel) && isWebp(join(root, rel)));
  const jobs = sources.map((rel) => ({ kind, rel, out: derivedPath(kind, rel), hash: shortHash(join(root, rel)) }))
    .filter(({ out, hash }) => !existsSync(join(root, out)) || readSources(join(root, dirname(out), SOURCES))[basename(out)] !== hash);
  const expected = new Set(sources.map((rel) => derivedPath(kind, rel)));
  const orphans = paths.filter((rel) => basename(dirname(rel)) === kind.folder && rel.endsWith(`.${kind.format}`) && kind.source.test(`${dirname(dirname(rel))}/${basename(rel, extname(rel))}.webp`) && !expected.has(rel));
  return { jobs, orphans };
}

/** Records each made file's source hash in its folder's sources.json and drops removed files from it. */
function recordSources(root, jobs, orphans) {
  for (const folder of new Set([...jobs.map(({ out }) => dirname(out)), ...orphans.map((orphan) => dirname(orphan))])) {
    const path = join(root, folder, SOURCES);
    const sources = readSources(path);
    for (const { out, hash } of jobs) if (dirname(out) === folder) sources[basename(out)] = hash;
    for (const orphan of orphans) if (dirname(orphan) === folder) delete sources[basename(orphan)];
    const names = Object.keys(sources).sort();
    if (names.length) writeFileSync(path, `${JSON.stringify(Object.fromEntries(names.map((name) => [name, sources[name]])), null, 2)}\n`);
    else if (existsSync(path)) rmSync(path);
  }
}

/** Makes every stale derived file, removes orphans, records the hashes. Returns one { kind, rel, out, size } per file made. */
export function makeDerived(root) {
  const made = [];
  for (const kind of DERIVED) {
    const { jobs, orphans } = staleDerived(kind, root);
    for (const { out } of jobs) mkdirSync(dirname(join(root, out)), { recursive: true });
    const reference = DERIVED.find((other) => other.kind === kind.reference);
    const rule = (rel) => ({ box: kind.box, fit: "contain", alpha: true, quality: kind.quality, method: kind.method, format: kind.format, speed: kind.speed, qualities: kind.qualities, psnr: kind.psnr, reference: reference && derivedPath(reference, rel) });
    const results = convertAll(root, jobs.map(({ rel, out }) => ({ rel, webp: out, rule: rule(rel) })));
    for (const orphan of orphans) rmSync(join(root, orphan));
    recordSources(root, jobs, orphans);
    made.push(...jobs.map((job, index) => ({ kind: kind.kind, rel: job.rel, out: job.out, size: results[index].size })));
  }
  return made;
}
