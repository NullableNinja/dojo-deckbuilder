#!/usr/bin/env node
// Drives #play on a phone (app/play/play-phone.tsx) and screenshots each state, light and dark: the ticket, each sheet, a
// Tag Team, the Recent row; and checks the sheets' keyboard contract and 44px targets. Report only.
//   node scripts/probes/play-phone-check.mjs --base http://localhost:4173/dojo-deckbuilder/ --out DIR
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { veteranRecords } from "../lib/phone-budget-veteran.mjs";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const args = process.argv.slice(2);
const flag = (name, fallback) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : fallback; };
const base = flag("--base"); const out = flag("--out"); mkdirSync(out, { recursive: true });
const records = { ...veteranRecords(), "paper-fu:paper-fu-replays-v1": JSON.stringify(["core-character-coach-karen", "core-character-crash-test-dummy", "core-character-baron-von-backflip"].map((id, n) => ({ id: `m${n}`, at: "2026-12-11T10:00:00Z", mode: "quick-duel", fighters: [id, "core-character-boo-fu"], human: 0, winner: 0, rounds: 3, code: "x" }))) };
const problems = [];
const browser = await chromium.launch();
for (const theme of ["light", "dark"]) {
  const context = await browser.newContext({ viewport: { width: 375, height: 667 }, deviceScaleFactor: 2, colorScheme: theme, reducedMotion: "reduce", isMobile: true, hasTouch: true, serviceWorkers: "block" });
  await context.addInitScript((seed) => { try { if (sessionStorage.getItem("seeded")) return; sessionStorage.setItem("seeded", "1"); for (const [k, v] of Object.entries(seed)) localStorage.setItem(k, v); } catch {} }, records);
  const page = await context.newPage();
  page.on("pageerror", (e) => problems.push(`${theme}: ${e.message}`));
  await page.goto(`${base}#play`); await page.waitForSelector(".play-phone", { timeout: 20000 }); await page.waitForTimeout(1200);
  const shot = async (name) => { await page.waitForTimeout(300); await page.screenshot({ path: `${out}/${name}-${theme}.png` }); };
  await shot("1-ticket");
  const small = await page.evaluate(() => [...document.querySelectorAll(".play-phone button, .play-phone [role=radio]")].filter((el) => { const r = el.getBoundingClientRect(); return r.width && (r.width < 44 || r.height < 44); }).map((el) => el.className));
  if (small.length) problems.push(`${theme}: small targets ${small.join(", ")}`);
  // Each sheet opens as a modal, Escape closes it, and focus returns to the row that opened it. The ticket's rows are
  // Game, Rules and the Cards link (a page, not a sheet), so Rules is the last button among them.
  for (const [name, selector] of [["2-game", ".play-ticket-phone__rows button.play-phone-row:first-child"], ["3-fighter", ".play-ticket-phone__actions .play-phone-row"], ["4-rules", ".play-ticket-phone__rows button.play-phone-row:last-of-type"]]) {
    await page.locator(selector).focus(); await page.keyboard.press("Enter"); await page.waitForTimeout(300);
    const modal = await page.evaluate(() => Boolean(document.querySelector("dialog.play-sheet[open]")?.matches(":modal")));
    if (!modal) problems.push(`${theme} ${name}: sheet is not modal`);
    await shot(name);
    await page.keyboard.press("Escape"); await page.waitForTimeout(200);
    const back = await page.evaluate((sel) => document.activeElement === document.querySelector(sel), selector);
    if (!back) problems.push(`${theme} ${name}: focus did not return`);
  }
  // Tag Team: the fighter you had comes along as the first pick; then roll the rest.
  await page.locator(".play-ticket-phone__rows button.play-phone-row:first-child").click(); await page.locator(".play-game-tile[data-mode=tag-team]").click(); await page.waitForTimeout(300);
  const carried = await page.locator(".play-phone-team__slot.is-filled").count();
  if (carried !== 1) problems.push(`${theme}: Tag Team carried ${carried} fighters, expected 1`);
  await shot("5-tag-one");
  await page.locator(".play-ticket-phone__actions .play-phone-row").click(); await page.waitForTimeout(300); await shot("6-team-sheet");
  await page.keyboard.press("Escape"); await page.locator(".play-phone-roll").click(); await shot("7-tag-ready");
  await context.close();
}
await browser.close();
console.log(problems.length ? problems.join("\n") : "play-phone-check: no problems");
