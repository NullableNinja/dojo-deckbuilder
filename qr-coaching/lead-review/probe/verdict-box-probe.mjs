#!/usr/bin/env node
// The `.qr-verdict` box on the result screen (lead review of #370, SHOULD 1): opens #play on a finished, won match of an
// event kind (a launch request made by finished-launch.mjs), as the shots harness does (seeded, frozen clock, reduced
// motion, Level 30 save), scrolls the verdict into view and captures the result's screen. It also prints the verdict's
// computed box, so a lost stylesheet shows as a number, not only as a picture.
//   node verdict-box-probe.mjs --repo <worktree> --base <url> --out <dir> --launch exam=<file>,story=<file> [--sizes a,b]
import { mkdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

const args = Object.fromEntries(process.argv.slice(2).reduce((pairs, arg, index, all) => (arg.startsWith("--") ? [...pairs, [arg.slice(2), all[index + 1]]] : pairs), []));
const out = resolve(args.out);
mkdirSync(out, { recursive: true });
const repo = resolve(args.repo);
const shots = await import(pathToFileURL(join(repo, "scripts/probes/shots.mjs")).href);
const { veteranSave } = await import(pathToFileURL(join(repo, "scripts/measure/perf-audit.mjs")).href);
const { chromium } = createRequire("/opt/node22/lib/node_modules/")("playwright");
const launches = Object.fromEntries(args.launch.split(",").map((entry) => entry.split("=")));
const only = args.sizes ? args.sizes.split(",") : null;
const STEADY = ["--disable-gpu", "--force-color-profile=srgb", "--disable-lcd-text", "--font-render-hinting=none", "--disable-partial-raster", "--disable-skia-runtime-opts"];
const browser = await chromium.launch({ args: STEADY });
try {
  for (const [kind, file] of Object.entries(launches)) for (const size of shots.SIZES.filter((entry) => !only || only.includes(entry.name))) for (const theme of ["light", "dark"]) {
    const opts = { ...shots.parseArgs(["--routes", "play"]), launch: JSON.parse(readFileSync(file, "utf8")) };
    const context = await shots.shotContext(browser, { size, theme, saved: veteranSave(), opts });
    const page = await context.newPage();
    await page.goto(`${args.base}#play`);
    const verdict = page.locator(".qr-verdict").first();
    await verdict.waitFor({ state: "visible", timeout: 60_000 });
    await shots.closePassingNotes(page);
    await verdict.evaluate((element) => element.scrollIntoView({ block: "center" }));
    await page.mouse.move(0, 0);
    await page.waitForTimeout(800);
    const box = await verdict.evaluate((element) => { const style = getComputedStyle(element); return `padding ${style.padding}; border-left ${style.borderLeftWidth} ${style.borderLeftStyle}; background ${style.backgroundColor}`; });
    const name = `verdict-${kind}-${size.name}-${theme}.png`;
    await page.screenshot({ path: join(out, name), caret: "hide", animations: "disabled" });
    console.log(`${name}: ${box}`);
    await context.close();
  }
} finally { await browser.close(); }
