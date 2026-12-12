#!/usr/bin/env node
// Screenshots of #play on phones (360/375/390/430), light and dark, new and veteran save. Report only.
//   node scripts/probes/play-phone-shots.mjs --base http://localhost:4173/dojo-deckbuilder/ --out DIR [--hash play] [--tag today]
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { veteranRecords } from "../lib/phone-budget-veteran.mjs";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const args = process.argv.slice(2);
const flag = (name, fallback) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : fallback; };
const base = flag("--base"); const out = flag("--out"); const hash = flag("--hash", "play"); const tag = flag("--tag", "today");
const widths = (flag("--widths", "360,375,390,430")).split(",").map(Number);
const heights = { 360: 780, 375: 667, 390: 844, 430: 932 };
const themes = flag("--themes", "light,dark").split(","); const profiles = flag("--profiles", "fresh,veteran").split(",");
const steps = flag("--steps", "1").split(",");
mkdirSync(out, { recursive: true });
const veteran = veteranRecords();
const browser = await chromium.launch();
const report = [];
for (const width of widths) for (const theme of themes) for (const profile of profiles) {
  const context = await browser.newContext({ viewport: { width, height: heights[width] ?? 800 }, deviceScaleFactor: 2, colorScheme: theme, reducedMotion: "reduce", isMobile: true, hasTouch: true, serviceWorkers: "block" });
  await context.addInitScript(({ records, who }) => { try { if (sessionStorage.getItem("seeded")) return; sessionStorage.setItem("seeded", "1"); if (who === "veteran") for (const [k, v] of Object.entries(records)) localStorage.setItem(k, v); } catch {} }, { records: veteran, who: profile });
  const page = await context.newPage();
  const errors = []; page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`${base}${flag("--query", "")}#${hash}`);
  await page.waitForSelector(".shell-top", { timeout: 20000 });
  await page.waitForTimeout(1800);
  // Close a first-match offer or reveal if one is open, so the shot shows Play.
  for (const sel of ["button:has-text('Play normally')", "dialog[open] button:has-text('Later')", "dialog[open] button:has-text('Not now')", "dialog[open] button:has-text('Skip')", "[aria-label*='Dismiss' i]", "[aria-label*='Close' i]:visible"]) { const b = page.locator(sel).first(); if (await b.count() && await b.isVisible().catch(() => false)) { await b.click().catch(() => {}); await page.waitForTimeout(300); } }
  for (const step of steps) {
    if (step !== "1") { const b = page.locator(step).first(); if (await b.count()) { await b.click().catch(() => {}); await page.waitForTimeout(700); } }
    const name = `${tag}-${width}-${theme}-${profile}-${steps.indexOf(step)}.png`;
    if (!args.includes("--keep-scroll")) await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(250);
    await page.screenshot({ path: `${out}/${name}` });
    const m = await page.evaluate(() => ({ doc: document.documentElement.scrollHeight, vh: innerHeight, sideways: document.documentElement.scrollWidth > innerWidth + 1, small: [...document.querySelectorAll("main button, main a, main [role=radio], main input")].filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && (r.height < 44 || r.width < 44) && getComputedStyle(el).visibility !== "hidden"; }).map((el) => `${(el.textContent || el.getAttribute("aria-label") || el.tagName).trim().slice(0, 28)} ${Math.round(el.getBoundingClientRect().width)}x${Math.round(el.getBoundingClientRect().height)}`).slice(0, 12), words: (document.querySelector("main")?.innerText.slice(0, 20000).split(/\s+/).length) ?? 0 }));
    report.push({ name, width, theme, profile, ...m, errors: [...errors] });
  }
  await context.close();
}
await browser.close();
writeFileSync(`${out}/${tag}-report.json`, JSON.stringify(report, null, 2));
for (const r of report) console.log(r.name, `${(r.doc / r.vh).toFixed(2)} screens`, r.sideways ? "SIDEWAYS" : "", `words≈${r.words}`, r.errors.length ? `ERR ${r.errors[0]}` : "");
