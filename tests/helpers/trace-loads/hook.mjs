// The module hook of tests/helpers/trace-loads/preload.mjs: appends every file a module load resolves to the trace file.
import { appendFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

let out = null;
export function initialize(data) { out = data.out; }
export async function resolve(specifier, context, next) {
  const result = await next(specifier, context);
  if (out && result.url.startsWith("file:")) appendFileSync(out, `${fileURLToPath(result.url)}\n`);
  return result;
}
