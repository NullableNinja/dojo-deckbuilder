#!/usr/bin/env node
// Quarterly Review coaching probe (lane L15, proposal 12). Drives the built site the way the shots harness does (seeded
// randomness, frozen Monday clock, reduced motion, Level 30 save, scripts/probes/shots.mjs shotContext) and captures:
//   qr-call-r3      the first coaching pause (round 3): Start the review, Skip to coaching break, the calls open;
//   qr-call-last    the last coaching pause the bout reaches (keep the plan at every call), where notches are reached;
//   qr-filed        the review page, full page, after that attempt is filed: the week's meter with reached notches.
// Every state at the six definition-of-done sizes in light and dark. The pointer is parked at 0,0 before each capture
// so no card is caught in its hover state.
//
//   node qr-coaching-probe.mjs --repo <worktree> --base http://localhost:4301/dojo-deckbuilder/ --out <dir>
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

const args = Object.fromEntries(process.argv.slice(2).reduce((pairs, arg, index, all) => (arg.startsWith("--") ? [...pairs, [arg.slice(2), all[index + 1]]] : pairs), []));
const repo = resolve(args.repo);
const out = resolve(args.out);
const only = args.sizes ? args.sizes.split(",") : null;
mkdirSync(out, { recursive: true });
const shots = await import(pathToFileURL(join(repo, "scripts/probes/shots.mjs")).href);
const { veteranSave } = await import(pathToFileURL(join(repo, "scripts/measure/perf-audit.mjs")).href);
const { chromium } = createRequire("/opt/node22/lib/node_modules/")("playwright");
const opts = { ...shots.parseArgs(["--routes", "review"]), out };
const STEADY = ["--disable-gpu", "--force-color-profile=srgb", "--disable-lcd-text", "--font-render-hinting=none", "--disable-partial-raster", "--disable-skia-runtime-opts"];

const capture = async (page, file, fullPage = false) => {
  await page.mouse.move(0, 0);
  await page.waitForTimeout(400);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: join(out, file), caret: "hide", animations: "disabled", fullPage });
  console.log(`✓ ${file}`);
};

async function run(browser, size, theme) {
  const context = await shots.shotContext(browser, { size, theme, saved: veteranSave(), opts });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${args.base}#review`);
  await shots.settle(page);
  await shots.closePassingNotes(page);
  await page.locator(".qr-start").click();
  await page.locator(".bout-reel__skip").click();
  await page.waitForSelector(".qr-call", { state: "visible" });
  await capture(page, `qr-call-r3-${size.name}-${theme}.png`);
  // Keep the plan at every call; shoot the last pause the bout reaches.
  for (let call = 2; call <= 4; call += 1) {
    await page.locator(".qr-call .qr-plan.is-current").click();
    await page.locator(".bout-reel__skip").click();
    const next = await Promise.race([page.waitForSelector(".qr-call", { state: "visible" }).then(() => "call"), page.waitForSelector(".bout-reel__controls .button.primary", { state: "visible" }).then(() => "end")]);
    if (next === "end") break;
    await capture(page, `qr-call-last-${size.name}-${theme}.png`);
  }
  if (await page.locator(".qr-call").count()) { await page.locator(".qr-call .qr-plan.is-current").click(); await page.locator(".bout-reel__skip").click(); }
  await page.locator(".bout-reel__controls .button.primary").click();
  await page.waitForSelector(".qr-verdict", { state: "visible" });
  await shots.closePassingNotes(page);
  await capture(page, `qr-filed-${size.name}-${theme}.png`, true);
  if (errors.length) console.log(`  page errors: ${errors.join("; ")}`);
  await context.close();
}

const browser = await chromium.launch({ args: STEADY });
try {
  for (const size of shots.SIZES.filter((entry) => !only || only.includes(entry.name))) for (const theme of ["light", "dark"]) await run(browser, size, theme);
} finally { await browser.close(); }
