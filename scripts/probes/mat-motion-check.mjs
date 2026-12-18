#!/usr/bin/env node
// Reduced motion on the mat, checked in a browser: with the player's Reduced motion setting on, no element of the
// Face-off or the phone mat (with a card picked, so the standing card shows), nor its ::before or ::after, computes an
// animation. The mat keeps its own reduced-motion rules (the page-wide rule skips it: app/ui/reduced-motion-pages.ts),
// so this is what proves they still cover it.
//
//   npm run build && node scripts/probes/mat-motion-check.mjs [--dist dist]
//
// Exits 1 and lists each animated element (its tag, classes and animation-name) when any is found.
import { resolve } from "node:path";
import { loadPlaywright, serveDist } from "../measure/perf-audit.mjs";

const args = process.argv.slice(2);
const DIST = args.includes("--dist") ? args[args.indexOf("--dist") + 1] : "dist";
/** The player's settings record (app/platform/user-preferences.ts, USER_PREFERENCES_STORAGE_KEY). */
const USER_PREFERENCES_KEY = "paper-fu:paper-fu-user-profile-v1";
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true };

/** Every element under `root` (and its ::before and ::after) whose computed animation is not none. */
function animatedUnder(rootSelector) {
  const root = document.querySelector(rootSelector);
  if (!root) return [`no ${rootSelector} on the page`];
  const found = [];
  for (const element of [root, ...root.querySelectorAll("*")]) {
    for (const pseudo of [null, "::before", "::after"]) {
      const name = getComputedStyle(element, pseudo).animationName;
      if (name && name !== "none") found.push(`${element.tagName.toLowerCase()}.${[...element.classList].join(".")}${pseudo ?? ""}: ${name}`);
    }
  }
  return found;
}

const { chromium } = loadPlaywright();
const server = await serveDist(resolve(DIST), { http2: false });
const browser = await chromium.launch();
const failures = [];
try {
  const context = await browser.newContext({ ...PHONE, serviceWorkers: "block" });
  await context.addInitScript(([key, value]) => { try { localStorage.setItem(key, value); } catch (error) { console.warn("mat-motion-check: storage blocked", error); } }, [USER_PREFERENCES_KEY, JSON.stringify({ reducedMotion: true })]);
  const page = await context.newPage();
  page.setDefaultTimeout(60_000);
  await page.goto(`${server.origin}${server.base}#play`);
  const normally = page.getByRole("button", { name: "Play normally" });
  // The first-match offer opens on a fresh profile (app/learn/tour/guided-tours.tsx): decline it, as most players do.
  if (await normally.waitFor({ state: "visible", timeout: 8000 }).then(() => true, () => false)) await normally.click();
  await page.getByRole("button", { name: /Start duel/ }).first().click();
  await page.locator(".face-off-go").waitFor();
  await page.waitForTimeout(800);
  if ((await page.evaluate(() => document.documentElement.dataset.motion)) !== "reduced") failures.push("the Reduced motion setting did not reach <html data-motion>");
  failures.push(...(await page.evaluate(animatedUnder, ".face-off")).map((line) => `Face-off: ${line}`));
  await page.locator(".face-off-go").click();
  for (let step = 0; step < 20; step += 1) {
    const sheet = page.locator(".qd-choice__options button:enabled, dialog[open] button:enabled").last();
    if (!(await sheet.count())) break;
    // A sheet can close itself between finding and clicking it; the loop looks again either way.
    await sheet.click({ timeout: 3000 }).catch((error) => console.warn("mat-motion-check: a sheet closed before its click", error.message));
    await page.waitForTimeout(300);
  }
  await page.locator(".pm-card:not(.pm-card--starter)").first().click({ force: true });
  await page.locator(".pm-stand").waitFor();
  await page.waitForTimeout(800);
  failures.push(...(await page.evaluate(animatedUnder, ".phone-mat")).map((line) => `Mat: ${line}`));
} finally {
  await browser.close();
  server.close();
}
if (failures.length) {
  console.error(`Reduced motion: ${failures.length} animated on the mat:\n${failures.map((line) => `  ✗ ${line}`).join("\n")}`);
  process.exit(1);
}
console.log("Reduced motion: nothing on the Face-off or the phone mat animates.");
