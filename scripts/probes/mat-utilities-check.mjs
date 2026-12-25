#!/usr/bin/env node
// Browser check of the table mat's utilities (design study W1-04): on a tablet and a desktop the utilities bar (More and
// Auto) never overlaps the action pill, its phase word or the coach line, and every item in the More menu is a 44px
// target. Exits 1 on any problem.
//   npm run dev
//   node scripts/probes/mat-utilities-check.mjs --base http://localhost:5173/dojo-deckbuilder/ [--sizes 820x1180,1024x768,1440x900]
import { createRequire } from "node:module";
import { veteranRecords } from "../lib/phone-budget-veteran.mjs";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const args = process.argv.slice(2);
const flag = (name, fallback) => { const at = args.indexOf(name); return at >= 0 ? args[at + 1] : fallback; };
const base = flag("--base", "http://localhost:5173/dojo-deckbuilder/");
const sizes = flag("--sizes", "820x1180,1024x768,1440x900").split(",").map((size) => size.split("x").map(Number));
const INTRO = "button.face-off-go, button.scene-reveal-dismiss, button:has-text('Back to the mat')";

/** Runs in the page: the boxes that must not meet the utilities bar, and the bar's own items. */
function measure() {
  const box = (selector) => { const element = document.querySelector(selector); if (!element) return null; const r = element.getBoundingClientRect(); return r.width && r.height ? { left: r.left, top: r.top, right: r.right, bottom: r.bottom } : null; };
  return { bar: box(".qd-mat-utilities"), pill: box(".qd-action-pill"), phase: box(".qd-action-pill-status"), coach: box(".qd-coach, .qd-action-pill-coach"),
    items: [...document.querySelectorAll(".qd-mat-utilities > *:not(.qd-mat-rules)")].map((element) => { const target = element.matches("details") ? element.querySelector("summary") : element; const r = target.getBoundingClientRect(); return { label: target.textContent.trim().slice(0, 20), left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height }; }) };
}

const overlaps = (a, b) => Boolean(a && b) && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;

const browser = await chromium.launch();
let failures = 0;
for (const [width, height] of sizes) for (const theme of ["light", "dark"]) {
  const context = await browser.newContext({ viewport: { width, height }, colorScheme: theme, reducedMotion: "reduce", serviceWorkers: "block" });
  // Seed once per tab, so a reload inside the page keeps whatever the page saved since.
  await context.addInitScript((records) => { if (sessionStorage.getItem("probe-seeded")) return; sessionStorage.setItem("probe-seeded", "1"); for (const [key, value] of Object.entries(records)) localStorage.setItem(key, value); }, veteranRecords());
  const page = await context.newPage();
  await page.goto(`${base}#play`);
  await page.locator("button:has-text('Start duel')").filter({ visible: true }).first().click({ timeout: 20000 });
  for (let step = 0; step < 4; step += 1) { await page.waitForTimeout(1500); await page.locator(INTRO).filter({ visible: true }).first().click({ timeout: 1500 }).then(() => true, () => false); }
  const found = await page.evaluate(measure);
  const problems = [];
  if (!found.bar) problems.push("no utilities bar");
  // The overlap checks below read false for a missing box, so the boxes they need must be there (the coach line is optional).
  if (!found.pill) problems.push("no action pill to keep clear of");
  if (!found.items.length) problems.push("no utilities to measure");
  // Each item, not the bar's box: the pills used to spill out of a fixed-width bar over their neighbours.
  for (const item of found.items) for (const [name, other] of [["action pill", found.pill], ["phase word", found.phase], ["coach line", found.coach]]) if (overlaps(item, other)) problems.push(`"${item.label}" overlaps the ${name}`);
  for (const item of found.items) if (item.width < 44 || item.height < 44) problems.push(`"${item.label}" is ${Math.round(item.width)}×${Math.round(item.height)}`);
  if (problems.length) { failures += 1; console.log(`✗ ${width}×${height} ${theme}: ${problems.join("; ")}`); }
  else console.log(`✓ ${width}×${height} ${theme}: ${found.items.map((item) => item.label).join(" · ")}`);
  await context.close();
}
await browser.close();
if (failures) { console.error(`${failures} mat utilities check(s) failed`); process.exit(1); }
