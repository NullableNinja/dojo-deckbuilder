// What a source file pulls in at run time: every module reached through its static imports and re-exports
// (`export … from`, bare `import "x"`), type-only ones left out as TypeScript erases them, and the packages among them.
// For pins that keep a module framework-free.
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const IMPORT = /^(?:import|export)\s+(type\s+)?(?:[^;]*?from\s+)?["']([^"']+)["']/gm;
const EXTENSIONS = ["", ".ts", ".tsx", ".mjs", ".js"];

/** `{ files, packages }` reached from `file` (absolute or relative to the working directory). */
export function importReach(file) {
  const files = new Set(), packages = new Set();
  const visit = (path) => {
    if (files.has(path)) return;
    files.add(path);
    for (const [, typeOnly, specifier] of readFileSync(path, "utf8").matchAll(IMPORT)) {
      if (typeOnly) continue;
      if (!specifier.startsWith(".")) { packages.add(specifier); continue; }
      const base = resolve(dirname(path), specifier);
      const found = EXTENSIONS.map((extension) => base + extension).find((candidate) => existsSync(candidate) && !candidate.endsWith("/"));
      if (found) visit(found);
    }
  };
  visit(resolve(file));
  return { files, packages };
}
