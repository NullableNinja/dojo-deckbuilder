// Import this first in a test that loads app .tsx components; see tests/helpers/tsx-hook-loader.mjs.
import { register } from "node:module";

register("./tsx-hook-loader.mjs", import.meta.url);

/** The hooks `render` called directly from the function named `owner` (not from anything it calls). */
export function hooksOf(owner, render) {
  const log = [];
  globalThis.__hookLog = log;
  try { return { result: render(), hooks: log.filter((call) => call.at.startsWith(`at ${owner} `)).map((call) => call.name) }; }
  finally { globalThis.__hookLog = null; }
}
