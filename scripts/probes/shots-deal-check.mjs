#!/usr/bin/env node
// Browser check that the screenshot harness deals the same bout every run (scripts/probes/shots.mjs). It opens #play on a
// built site in the harness's own seeded context (shotContext: seeded randomness, fixed clock, the veteran save), presses
// Start (half the runs at once, half after the page settled) and reads the seed of the bout the mat saved before its
// first move. Every run, in light and in dark, however soon Start is pressed, must deal the same seed, or two shot runs
// of one build can show different bouts. The speed lane's report on PR #249: the mat drew its seed again when React ran
// its opening render twice; app/mat/mat-session.ts now deals once per launch.
//
//   npm run build && npm run shots:deal-check -- [--dist dist] [--runs 8]
import { resolve } from "node:path";
import { loadPlaywright, serveDist, veteranSave } from "../measure/perf-audit.mjs";
import { SIZES, parseArgs, settle, shotContext } from "./shots.mjs";

const args = process.argv.slice(2);
const option = (name, fallback) => { const at = args.indexOf(name); return at >= 0 ? args[at + 1] : fallback; };
const runs = Number(option("--runs", 8));
if (!Number.isInteger(runs) || runs < 2) throw new Error("--runs must be a whole number, 2 or more");
const opts = parseArgs(["--routes", "play"]);
const size = SIZES.find((entry) => entry.name === "phone-390");
const saved = veteranSave();

/** The seed of the bout Start deals, read from the duel the mat saves before its first move. */
async function dealtSeed(browser, origin, theme, settled) {
  const context = await shotContext(browser, { size, theme, saved, opts: { ...opts, scale: 1 } });
  try {
    const page = await context.newPage();
    await page.goto(`${origin}#play`);
    // Half the runs press Start as soon as it shows, while the page is still loading (when a late update made React run
    // the mat's opening render again: about one run in five on the build before the fix), half once the page settled.
    if (settled) await settle(page);
    await page.getByRole("button", { name: /^Start\b/i }).first().click({ timeout: 30_000 });
    const handle = await page.waitForFunction(() => {
      const key = Object.keys(localStorage).find((name) => name.endsWith("ddb-engine-duel"));
      return key ? JSON.parse(localStorage.getItem(key)).setup.seed : null;
    }, null, { timeout: 30_000 });
    return await handle.jsonValue();
  } finally {
    await context.close();
  }
}

const server = await serveDist(resolve(option("--dist", "dist")));
const browser = await loadPlaywright().chromium.launch();
const dealt = [];
try {
  for (const theme of opts.themes) for (let run = 1; run <= runs; run += 1) {
    const settled = run % 2 === 0;
    const seed = await dealtSeed(browser, `${server.origin}${server.base}`, theme, settled).catch((error) => `failed: ${String(error.message ?? error).split("\n")[0]}`);
    dealt.push({ theme, run, seed });
    console.log(`${theme} run ${run} (${settled ? "after the page settled" : "as soon as Start shows"}): ${seed}`);
  }
} finally {
  await browser.close();
  server.close();
}
const seeds = new Set(dealt.map((entry) => entry.seed));
const ok = seeds.size === 1 && dealt.every((entry) => Number.isInteger(entry.seed));
console.log(ok ? `✓ ${dealt.length} runs dealt the same bout (seed ${[...seeds][0]})` : `✗ ${dealt.length} runs dealt ${seeds.size} different bouts: ${[...seeds].join(", ")}`);
if (!ok) process.exit(1);
