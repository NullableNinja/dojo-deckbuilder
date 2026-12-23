// Preloaded into every thread of a traced check (node --import, which worker threads inherit): every module the thread
// resolves, every file it reads and every directory it lists go into TRACE_LOADS_FILE, one absolute path a line (tests/helpers/trace-loads/run.mjs).
import fs from "node:fs";
import { register, syncBuiltinESMExports } from "node:module";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const out = process.env.TRACE_LOADS_FILE;
if (!out) throw new Error("trace-loads: TRACE_LOADS_FILE is not set");
const append = fs.appendFileSync;
// A path relative to the working directory (the scripts read "content/…" from the repository root) is made absolute.
const note = (path) => { if (typeof path === "string" || path instanceof URL) append(out, `${resolve(path instanceof URL ? fileURLToPath(path) : path)}\n`); };
// Files read, and directories listed: a listing's entries are data too (a chapter folder, the backdrops on disk).
for (const [owner, name] of [[fs, "readFileSync"], [fs, "readFile"], [fs, "readdirSync"], [fs.promises, "readFile"], [fs.promises, "readdir"]]) {
  const real = owner[name];
  owner[name] = (path, ...rest) => { note(path); return real.call(owner, path, ...rest); };
}
syncBuiltinESMExports();
register(new URL("./hook.mjs", import.meta.url), { data: { out } });
