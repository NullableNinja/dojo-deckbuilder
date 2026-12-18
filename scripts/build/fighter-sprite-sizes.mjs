// The fighter-sprite-sizes Vite plugin: serves each sprite's derived files (scripts/build/art-derived.mjs: the half-size
// WebP twin and its AVIF copy, made by scripts/build/art-intake.mjs) at the sprite's own URL with the kind's suffix in
// place of its extension (".half.webp", ".half.avif"), so the page picks a size and format (app/mat/sprite-size.ts)
// without shipping a second list of URLs.
//
// Build: every emitted sprite asset gets its derived files emitted beside it (assets/01-ready-stance-<hash>.half.webp,
//   .half.avif). A derived file not made yet (a drop-in the intake has not seen) ships the file it is checked against,
//   or the sprite itself, under its name, so the page never asks for a file that does not exist; the build lists those.
// Dev: a request for <sprite><suffix> is answered the same way from the files on disk.
import { existsSync, readFileSync } from "node:fs";
import { extname, isAbsolute, resolve, sep } from "node:path";
import { DERIVED, derivedPath } from "./art-derived.mjs";

const SPRITE = /[\\/](app[\\/]assets[\\/]fighters|content[\\/]additions[\\/]fighters)[\\/][^\\/]+[\\/]sprites[\\/][^\\/]+\.(webp|png)$/i;
const KINDS = DERIVED.filter((kind) => kind.source.test("app/assets/fighters/x/sprites/01-ready-stance.webp"));

/** The built file name of a sprite's derived file of this kind. */
export const derivedFileName = (fileName, kind) => fileName.replace(/\.(webp|png)$/i, kind.suffix);

/** Where a sprite's derived file of `kind` may come from on disk, best first: itself, the file it is checked against, the sprite. */
function candidates(sprite, kind) {
  const webp = sprite.replace(/\.png$/i, ".webp");
  const reference = KINDS.find((other) => other.kind === kind.reference);
  return [derivedPath(kind, webp), ...(reference ? [derivedPath(reference, webp)] : []), sprite];
}

/** Every derived file to emit for a bundle: [{ fileName, source, missing }]. Pure over the bundle and a file reader (tested). */
export function derivedFor(bundle, root, read = (path) => (existsSync(path) ? readFileSync(path) : null)) {
  const files = [];
  for (const output of Object.values(bundle)) {
    if (output.type !== "asset") continue;
    const original = (output.originalFileNames ?? []).map((name) => (isAbsolute(name) ? name : resolve(root, name))).find((name) => SPRITE.test(name));
    if (!original) continue;
    for (const kind of KINDS) {
      const [own, ...fallbacks] = candidates(original, kind);
      const made = read(own);
      const stand = made ?? fallbacks.slice(0, -1).map((path) => read(path)).find(Boolean) ?? output.source;
      files.push({ fileName: derivedFileName(output.fileName, kind), source: stand, missing: !made });
    }
  }
  return files;
}

/** Answers a dev request for <sprite><suffix> from disk; false when the request is not one. */
function serveDerived(root, path, response) {
  const kind = KINDS.find((candidate) => path.endsWith(candidate.suffix));
  const start = path.search(/\/(app|content)\//);
  if (!kind || start < 0) return false;
  const base = resolve(root, `.${path.slice(start)}`).slice(0, -kind.suffix.length);
  if (!base.startsWith(resolve(root) + sep) || !SPRITE.test(`${base}.webp`)) return false;
  const found = [...candidates(`${base}.webp`, kind), `${base}.png`].find((candidate) => existsSync(candidate));
  if (!found) return false;
  response.setHeader("Content-Type", { ".png": "image/png", ".avif": "image/avif" }[extname(found)] ?? "image/webp");
  response.end(readFileSync(found));
  return true;
}

export function fighterSpriteSizes() {
  let root = process.cwd();
  return {
    name: "paper-fu-fighter-sprite-sizes",
    configResolved(config) { root = config.root; },
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        if (!serveDerived(root, decodeURIComponent((request.url ?? "").split("?")[0]), response)) next();
      });
    },
    generateBundle(_options, bundle) {
      const files = derivedFor(bundle, root);
      for (const { fileName, source } of files) this.emitFile({ type: "asset", fileName, source });
      const missing = files.filter((file) => file.missing);
      if (missing.length) this.warn(`${missing.length} derived sprite file(s) are not made yet; each ships the nearest file it has. Run npm run art:intake.`);
    },
  };
}
