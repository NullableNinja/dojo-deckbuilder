// The fighter-sprite-sizes Vite plugin: serves each fighter sprite's half-size twin (sprites/half/<file>.webp, made by
// scripts/build/art-intake.mjs) at the sprite's own URL with ".half.webp" in place of its extension, so the page
// picks a size (app/mat/sprite-size.ts) without shipping a second list of URLs.
//
// Build: every emitted sprite asset gets its twin emitted beside it (assets/01-ready-stance-<hash>.half.webp). A sprite
//   whose twin is missing (a drop-in the intake has not seen yet) ships its full file under the twin's name, so the
//   page never asks for a file that does not exist; the build lists those.
// Dev: a request for <sprite>.half.webp is answered from sprites/half/<sprite>.webp, or the full file when missing.
import { existsSync, readFileSync } from "node:fs";
import { basename, dirname, extname, isAbsolute, join, resolve, sep } from "node:path";

const SPRITE = /[\\/](app[\\/]assets[\\/]fighters|content[\\/]additions[\\/]fighters)[\\/][^\\/]+[\\/]sprites[\\/][^\\/]+\.(webp|png)$/i;

/** The repository path of a sprite's half-size twin. */
export const twinPath = (sprite) => join(dirname(sprite), "half", `${basename(sprite, extname(sprite))}.webp`);
/** The built file name of a sprite's twin. */
export const twinFileName = (fileName) => fileName.replace(/\.(webp|png)$/i, ".half.webp");

/** Every twin to emit for a bundle: [{ fileName, source, missing }]. Pure over the bundle and a file reader (tested). */
export function twinsFor(bundle, root, read = (path) => (existsSync(path) ? readFileSync(path) : null)) {
  const twins = [];
  for (const output of Object.values(bundle)) {
    if (output.type !== "asset") continue;
    const original = (output.originalFileNames ?? []).map((name) => (isAbsolute(name) ? name : resolve(root, name))).find((name) => SPRITE.test(name));
    if (!original) continue;
    const twin = read(twinPath(original));
    twins.push({ fileName: twinFileName(output.fileName), source: twin ?? output.source, missing: !twin });
  }
  return twins;
}

export function fighterSpriteSizes() {
  let root = process.cwd();
  return {
    name: "paper-fu-fighter-sprite-sizes",
    configResolved(config) { root = config.root; },
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const path = decodeURIComponent((request.url ?? "").split("?")[0]);
        const start = path.search(/\/(app|content)\//);
        if (!path.endsWith(".half.webp") || start < 0) return next();
        const sprite = resolve(root, `.${path.slice(start)}`).replace(/\.half\.webp$/, "");
        if (!sprite.startsWith(resolve(root) + sep) || !SPRITE.test(`${sprite}.webp`)) return next();
        const found = [twinPath(`${sprite}.webp`), `${sprite}.webp`, `${sprite}.png`].find((candidate) => existsSync(candidate));
        if (!found) return next();
        response.setHeader("Content-Type", found.endsWith(".png") ? "image/png" : "image/webp");
        response.end(readFileSync(found));
      });
    },
    generateBundle(_options, bundle) {
      const twins = twinsFor(bundle, root);
      for (const { fileName, source } of twins) this.emitFile({ type: "asset", fileName, source });
      const missing = twins.filter((twin) => twin.missing);
      if (missing.length) this.warn(`${missing.length} fighter sprite(s) have no half-size twin yet; they ship full size. Run npm run art:intake.`);
    },
  };
}
