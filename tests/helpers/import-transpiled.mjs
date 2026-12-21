// Imports a module a test transpiled from app/ source (JSX and TypeScript stripped, neighbours stubbed). It is written
// under node_modules/.cache, so its bare imports ("react") resolve, at a name keyed on its own content: the file a test
// imports is always the code that test built. A fixed name raced when worktrees and lanes share one node_modules
// (symlinked across branches): a run could import another branch's transpile, written moments before. The write goes
// to a temporary name first and is renamed into place, so a reader never sees half a file.
import { createHash, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");

/** The file a transpile with this content is written to: node_modules/.cache/<cacheName>/<name>-<hash>.mjs. */
export function transpiledPath(cacheName, name, js) {
  const hash = createHash("sha256").update(js).digest("hex").slice(0, 16);
  return join(root, "node_modules/.cache", cacheName, `${name}-${hash}.mjs`);
}

/** Writes `js` (once per content) and imports it. */
export async function importTranspiled(cacheName, name, js) {
  const file = transpiledPath(cacheName, name, js);
  if (!existsSync(file)) {
    mkdirSync(dirname(file), { recursive: true });
    const temporary = `${file}.${process.pid}-${randomBytes(4).toString("hex")}.tmp`;
    writeFileSync(temporary, js);
    renameSync(temporary, file);
  }
  return import(pathToFileURL(file).href);
}
