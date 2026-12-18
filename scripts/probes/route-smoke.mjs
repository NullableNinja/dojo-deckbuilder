#!/usr/bin/env node
// Route smoke for the load split (docs/performance-audit.md): every main route of a built site, on a phone
// (390 x 844), in light and in dark, with a veteran's career (every mode open). Each route must render its page with
// its data and log no error. Screenshots go to --shots DIR when given.
//
//   node scripts/probes/route-smoke.mjs [--dist dist] [--shots DIR]
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { ROUTES, serveDist, loadPlaywright, veteranSave } from "../measure/perf-audit.mjs";

/** What each route must show once its data is in: a selector and how many of it at least. */
// A phone draws the compact Home, whose board is "Around the dojo" (the wide Home's is the Department Bulletin), and opens
// the Card Library in its List view (rows, not tiles).
const EXPECT = {
  home: { text: /Department Bulletin|Around the dojo/ },
  story: { selector: ".saga-arcs, .saga-screen, .story-mode" },
  play: { text: /Quick Duel|Play/ },
  cards: { selector: ".sp-tile, .catalog-list-row", count: 6 },
  collection: { text: /Collection|collection/ },
  forge: { text: /Forge/ },
  ladder: { text: /Ladder/ },
  settings: { text: /Agent identity/ },
  rules: { text: /Golden|Chapter|chapter/ },
  quickstart: { text: /Learn the mat/ },
  manual: { text: /Field Manual/ },
};
const EXTRA = [
  { key: "rules", label: "Full Rules", hash: "#rules" },
  { key: "quickstart", label: "Quick Start", hash: "#quickstart" },
  { key: "manual", label: "Field Manual", hash: "#manual" },
];

function parseArgs(argv) {
  const opts = { dist: "dist", shots: null };
  for (let index = 0; index < argv.length; index += 1) {
    if (argv[index] === "--dist") opts.dist = argv[++index];
    else if (argv[index] === "--shots") opts.shots = argv[++index];
    else throw new Error(`Unknown option ${argv[index]}`);
  }
  return opts;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const server = await serveDist(opts.dist);
  const origin = `${server.origin}/dojo-deckbuilder/`;
  const { chromium } = loadPlaywright();
  const browser = await chromium.launch();
  const save = veteranSave();
  if (opts.shots) mkdirSync(opts.shots, { recursive: true });
  const failures = [];
  try {
    for (const theme of ["light", "dark"]) {
      for (const route of [...ROUTES, ...EXTRA]) {
        const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, colorScheme: theme, serviceWorkers: "block" });
        await context.addInitScript(({ key, value }) => { try { if (!localStorage.getItem(key)) localStorage.setItem(key, value); } catch { /* blocked */ } }, save);
        const page = await context.newPage();
        const errors = [];
        page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
        page.on("console", (message) => { if (message.type() === "error") errors.push(`console: ${message.text()}`); });
        let problem = null;
        try {
          await page.goto(`${origin}${route.hash}`);
          await page.waitForFunction(() => { const stage = document.querySelector(".view-stage"); return stage && !stage.querySelector(".mat-loading") && (stage.textContent ?? "").trim().length > 40; }, null, { timeout: 30_000 });
          const expect = EXPECT[route.key];
          if (expect?.selector) await page.waitForFunction(({ selector, count }) => document.querySelectorAll(selector).length >= (count ?? 1), expect, { timeout: 15_000 });
          if (expect?.text) await page.waitForFunction((source) => new RegExp(source).test(document.querySelector(".view-stage")?.textContent ?? ""), expect.text.source, { timeout: 15_000 });
          await page.waitForTimeout(800);
          const applied = await page.evaluate(() => document.documentElement.dataset.theme);
          if (applied !== theme) problem = `theme is ${applied}`;
          if (opts.shots) await page.screenshot({ path: join(opts.shots, `${route.key}-${theme}.png`) });
        } catch (error) {
          problem = String(error.message ?? error).split("\n")[0];
          if (opts.shots) await page.screenshot({ path: join(opts.shots, `${route.key}-${theme}-failed.png`) }).catch(() => undefined);
        }
        if (errors.length) problem = [problem, ...errors].filter(Boolean).join(" | ");
        console.log(`${problem ? "✗" : "✓"} ${route.label} (${theme})${problem ? `: ${problem}` : ""}`);
        if (problem) failures.push(route.label);
        await context.close();
      }
    }
  } finally {
    await browser.close();
    server.close();
  }
  if (failures.length) process.exit(1);
}

main().catch((error) => { console.error(error); process.exit(1); });
