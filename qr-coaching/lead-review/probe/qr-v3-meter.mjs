#!/usr/bin/env node
// The week's meter on the V3 milestone table (lead review of #370, SHOULD 3). The V3 switch is off in the shipped build,
// so the probe reaches the table the way a player would on a paused raid: start a review, pause it (✕: the attempt is
// saved), mark the saved attempt as dealt on Boss rules 3 in the review's own record, and reload. The page then shows
// attemptMilestones for that attempt: 52/65/95/100/130. Captures the scorecard at each size and theme, and prints the
// smallest horizontal gap between two notch numbers that share a row (negative = they print over each other).
//   node qr-v3-meter.mjs --repo <worktree> --base <url> --out <dir> [--sizes a,b]
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

const args = Object.fromEntries(process.argv.slice(2).reduce((pairs, arg, index, all) => (arg.startsWith("--") ? [...pairs, [arg.slice(2), all[index + 1]]] : pairs), []));
const out = resolve(args.out);
mkdirSync(out, { recursive: true });
const shots = await import(pathToFileURL(join(resolve(args.repo), "scripts/probes/shots.mjs")).href);
const { veteranSave } = await import(pathToFileURL(join(resolve(args.repo), "scripts/measure/perf-audit.mjs")).href);
const { chromium } = createRequire("/opt/node22/lib/node_modules/")("playwright");
const only = args.sizes ? args.sizes.split(",") : null;
const STEADY = ["--disable-gpu", "--force-color-profile=srgb", "--disable-lcd-text", "--font-render-hinting=none", "--disable-partial-raster", "--disable-skia-runtime-opts"];
const browser = await chromium.launch({ args: STEADY });
try {
  for (const size of shots.SIZES.filter((entry) => !only || only.includes(entry.name))) for (const theme of ["light", "dark"]) {
    const context = await shots.shotContext(browser, { size, theme, saved: veteranSave(), opts: shots.parseArgs(["--routes", "review"]) });
    const page = await context.newPage();
    await page.goto(`${args.base}#review`);
    await shots.settle(page);
    await shots.closePassingNotes(page);
    await page.locator(".qr-start").click();
    await page.locator(".bout-reel__close").click();
    await page.waitForSelector(".qr-checkpoint");
    const marked = await page.evaluate(() => {
      const key = Object.keys(localStorage).find((name) => name.includes("quarterly-review"));
      const record = JSON.parse(localStorage.getItem(key));
      const holder = record.active ? record : record.value ?? record.data;
      if (!holder?.active) return `no active attempt under ${key}`;
      holder.active.bossRevision = 3;
      localStorage.setItem(key, JSON.stringify(record));
      return key;
    });
    await page.reload();
    await shots.settle(page);
    await shots.closePassingNotes(page);
    const card = page.locator(".qr-scorecard");
    await card.scrollIntoViewIfNeeded();
    await page.mouse.move(0, 0);
    await page.waitForTimeout(400);
    const report = await page.evaluate(() => {
      const spans = [...document.querySelectorAll(".qr-scorecard .qr-meter-notches span")].map((span) => ({ text: span.textContent, box: span.getBoundingClientRect() }));
      let gap = Infinity;
      for (let a = 0; a < spans.length; a += 1) for (let b = a + 1; b < spans.length; b += 1) {
        const [x, y] = [spans[a].box, spans[b].box];
        if (x.bottom <= y.top || y.bottom <= x.top) continue;
        gap = Math.min(gap, Math.max(y.left - x.right, x.left - y.right));
      }
      return { labels: spans.map((span) => span.text).join(","), gap: Math.round(gap * 10) / 10 };
    });
    const name = `v3-meter-${size.name}-${theme}.png`;
    await card.screenshot({ path: join(out, name), animations: "disabled", caret: "hide" });
    console.log(`${name}: notches ${report.labels}; smallest same-row gap ${report.gap}px (${marked})`);
    await context.close();
  }
} finally { await browser.close(); }
