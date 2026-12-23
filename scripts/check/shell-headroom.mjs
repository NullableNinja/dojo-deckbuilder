// How far Home's first-paint JavaScript is under its budget (scripts/check/check-bundle-budget.mjs), so the margin is
// seen shrinking before a pull request trips it. The bundle check records the shell's size of the last build it
// measured (outside dist, so the site never ships it); the health report reads that record, and a CI build under the
// warning margin gets a warning annotation.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
/** The last measured build's shell size. */
const SHELL_SIZE_RECORD = join(ROOT, "node_modules", ".cache", "paper-fu", "shell-size.json");
/** Under this margin the parked lazy old-save migration is due (docs/decisions/speed-battle.md, B38). */
export const HEADROOM_WARNING = 5 * 1024;

const kb = (bytes) => `${(bytes / 1024).toFixed(1)} KB`;

/** The headroom in words, with the warning when it is under the margin. */
export function headroomSentence({ jsGzip, budget }) {
  const left = budget - jsGzip;
  const line = `Shell headroom: ${kb(left)} under the ${kb(budget)} first-paint budget.`;
  return left < HEADROOM_WARNING ? `${line} Under ${kb(HEADROOM_WARNING)}: time for B38 (the parked lazy old-save migration, docs/decisions/speed-battle.md).` : line;
}

/** Records the shell's size of the build just measured and returns its headroom sentence. */
export function recordShellSize(size, record = SHELL_SIZE_RECORD) {
  mkdirSync(dirname(record), { recursive: true });
  writeFileSync(record, `${JSON.stringify(size)}\n`);
  return headroomSentence(size);
}

/** The health report's line: the last measured build's headroom, or how to get one. */
export function shellHeadroomLine(record = SHELL_SIZE_RECORD) {
  if (!existsSync(record)) return "Shell headroom: no build measured yet (npm run build).";
  return headroomSentence(JSON.parse(readFileSync(record, "utf8")));
}

/** A GitHub Actions warning annotation for a shell under the margin, or null. */
export function headroomAnnotation({ jsGzip, budget }) {
  return budget - jsGzip < HEADROOM_WARNING ? `::warning title=Shell headroom::${headroomSentence({ jsGzip, budget })}` : null;
}
