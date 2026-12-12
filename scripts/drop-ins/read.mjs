// Node's twin of app/drop-ins/*.ts: reads a drop-in folder (content/additions/<kind>/, any depth) into the same
// [{ path, data }] list import.meta.glob gives the browser. PAPERFU_ADDITIONS_DIR points it at another folder (the
// drop-in tests use a temporary copy). A file that is not valid JSON is skipped here; content:check names it.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ADDITIONS_DIR, isDropInData } from "../../engine/content/drop-ins.mjs";

const REPO = resolve(fileURLToPath(new URL("../..", import.meta.url)));

/** The folder drop-ins are read from: PAPERFU_ADDITIONS_DIR, else content/additions in this repository. */
export const additionsDir = () => resolve(process.env.PAPERFU_ADDITIONS_DIR ?? join(REPO, ADDITIONS_DIR));

/** Every data file under a folder, sorted, as paths relative to `base`. */
export function dataFiles(dir, base = dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name)).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name.startsWith(".") ? [] : dataFiles(path, base);
    return isDropInData(entry.name) ? [relative(base, path).split("\\").join("/")] : [];
  });
}

/** A kind's files as { path, data } (path as the repository names it), plus the ones that do not parse. */
export function readKindFiles(kind, dir = additionsDir()) {
  const files = [], broken = [];
  for (const rel of dataFiles(join(dir, kind))) {
    const path = `${ADDITIONS_DIR}/${kind}/${rel}`;
    try { files.push({ path, data: JSON.parse(readFileSync(join(dir, kind, rel), "utf8")) }); }
    catch (error) { broken.push({ path, error: error.message }); }
  }
  return { files, broken };
}

/** A kind's parsed files, the shape app/drop-ins/<kind>.ts default-exports. */
export const readDropIns = (kind) => readKindFiles(kind).files;
