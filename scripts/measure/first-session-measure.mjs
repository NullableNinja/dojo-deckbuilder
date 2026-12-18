#!/usr/bin/env node
// A brand-new player's first session on a phone (docs/design/monetisation-readiness-2026-12.md §1), played by a
// probe from cold open to Home after the first win. It times each step, counts the guide's notes and the taps the
// guided fight asks for, and records what Home offers next (the first pack, the next unlock). Report only.
//   npm run build && npx vite preview --port 4173
//   node scripts/measure/first-session-measure.mjs --base http://localhost:4173/dojo-deckbuilder/ [--out DIR]
// Times are the probe's, on the machine it runs on, with no network or CPU throttling: they show the shape of the
// session (screens, steps, waits), not how long a person takes to read. The study adds reading time separately.
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const args = process.argv.slice(2);
const flag = (name, fallback) => { const index = args.indexOf(name); return index >= 0 ? args[index + 1] : fallback; };
const base = flag("--base");
const out = flag("--out", null);
if (!base) throw new Error("Pass --base, the URL of a served build (see the header).");

const RESULT = /Incident Report|K\.O\. Poster|Certificate/;
const GUIDE_NOTE = /Orientation Day · Step (\d+) of (\d+)/i;
const MAX_ACTIONS = 300;

/** Taps one thing the guided fight is waiting for; returns what it tapped, or null when nothing is ready yet. */
async function tapNext(page) {
  const next = page.getByRole("button", { name: /^(Next|Got it|Continue|Done)$/ }).filter({ visible: true }).first();
  if (await next.count()) { await next.click(); return "guide note"; }
  // On a "do" step the guide moves focus to the control it lights; a player taps that control.
  const guiding = await page.locator(".tour-shield, .tour-scrim").count();
  const litLabel = guiding ? await page.evaluate(() => (document.activeElement?.tagName === "BUTTON" ? document.activeElement.innerText.trim().replace(/\s+/g, " ").slice(0, 32) : null)) : null;
  if (litLabel) { await page.evaluate(() => document.activeElement.click()); return `lit: ${litLabel}`; }
  // While a note is up, the rest of the mat is shielded: wait for the control the guide is about to light.
  if (guiding) return null;
  const dialog = page.locator("dialog[open] button:enabled:visible").last();
  if (await dialog.count()) { await dialog.click(); return "dialog"; }
  const dock = page.locator(".pm-dock button:enabled:visible").first();
  if (await dock.count()) { await dock.click(); return "dock"; }
  return null;
}

/** Plays the guided fight to its result; returns the actions taken and the guide's step count. */
async function playGuidedFight(page) {
  const actions = new Map();
  let steps = 0;
  for (let count = 0; count < MAX_ACTIONS; count += 1) {
    if (await page.locator("dialog[open]").filter({ hasText: RESULT }).count()) return { actions, steps };
    const notes = await page.getByText(GUIDE_NOTE).filter({ visible: true }).allTextContents();
    const total = notes[0]?.match(GUIDE_NOTE)?.[2];
    if (total) steps = Number(total);
    const tapped = await tapNext(page);
    if (tapped) actions.set(tapped, (actions.get(tapped) ?? 0) + 1);
    await page.waitForTimeout(tapped ? 350 : 500);
  }
  throw new Error(`The guided fight did not reach its result in ${MAX_ACTIONS} actions.`);
}

const visibleLabels = async (page, selector) => (await page.locator(selector).allInnerTexts()).map((text) => text.replace(/\s+/g, " ").trim()).filter(Boolean);

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: "block" });
const page = await context.newPage();
const started = Date.now();
const timeline = [];
const mark = async (step, shot) => {
  timeline.push({ step, seconds: Number(((Date.now() - started) / 1000).toFixed(1)) });
  if (out) await page.screenshot({ path: `${out}/${shot}.png` });
};
if (out) mkdirSync(out, { recursive: true });

await page.goto(base);
await page.getByRole("button", { name: /Fight the Dummy/ }).waitFor({ timeout: 30000 });
await mark("Home shows the Orientation Day lead", "01-home");
await page.getByRole("button", { name: /Fight the Dummy/ }).click();
await page.locator(".face-off-go").waitFor({ timeout: 30000 });
await mark("Face-off", "02-face-off");
await page.locator(".face-off-go").click();
const fight = await playGuidedFight(page);
await mark("First win: the result sheet", "03-result");
const resultActions = await visibleLabels(page, "dialog[open] button:visible");
await page.goto(`${base}#home`);
await page.getByText(/Booster Tickets? (saved|waiting)/).first().waitFor({ timeout: 30000 });
await mark("Home after the first win", "04-home-after");
const homeAfter = await visibleLabels(page, "main button:visible, main a:visible");
await browser.close();

const report = {
  viewport: "390x844 phone, no throttling",
  timeline,
  guideSteps: fight.steps,
  actions: Object.fromEntries(fight.actions),
  resultActions,
  homeAfterFirstWin: homeAfter.slice(0, 12),
};
console.log(JSON.stringify(report, null, 2));
if (out) writeFileSync(`${out}/first-session.json`, JSON.stringify(report, null, 2));
