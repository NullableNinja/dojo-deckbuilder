#!/usr/bin/env node
// The sign-in reminder in a real browser (docs/design/nav-shell/plan.md, M7). Builds the site into a temporary folder
// with placeholder cloud settings (a made-up project address and a public-format key: nothing is ever contacted, the
// player stays signed out), serves it, and drives Chromium with a fake clock at 390 and 1440, light and dark:
//   - nothing before 30 seconds; the memo after 30 seconds of visible time plus a calm moment;
//   - it never takes focus and is announced once, politely;
//   - opening the Desk makes it step aside; it comes back 5 seconds after the Desk closes;
//   - Escape inside it snoozes it (3 days, said in a toast) and hands focus to the Field Agent badge;
//   - its Sign in opens the ID card on its back (the Badge Office); closing the card unfinished counts as Not now.
//
//   npm run reminder:check
import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const dist = mkdtempSync(join(tmpdir(), "reminder-check-"));
const env = { ...process.env, VITE_SUPABASE_URL: "https://reminder-check.invalid", VITE_SUPABASE_ANON_KEY: "sb_publishable_reminder_check_placeholder" };
execFileSync(process.execPath, ["node_modules/vite/bin/vite.js", "build", "--outDir", dist, "--emptyOutDir", "--logLevel", "error"], { env, stdio: "inherit" });

const port = await new Promise((resolve) => { const server = createServer(); server.listen(0, () => { const { port: free } = server.address(); server.close(() => resolve(free)); }); });
const preview = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "preview", "--outDir", dist, "--port", String(port), "--strictPort"], { stdio: ["ignore", "pipe", "pipe"] });
await new Promise((resolve, reject) => { const timer = setTimeout(() => reject(new Error("preview did not start")), 20000); preview.stdout.on("data", (chunk) => { if (String(chunk).includes(String(port))) { clearTimeout(timer); resolve(); } }); });
const base = `http://localhost:${port}/dojo-deckbuilder/`;

const failures = [];
const browser = await chromium.launch();
try {
  for (const [width, height] of [[390, 844], [1440, 900]]) for (const theme of ["light", "dark"]) {
    const where = `${width} ${theme}`;
    const context = await browser.newContext({ viewport: { width, height }, colorScheme: theme, serviceWorkers: "block" });
    const page = await context.newPage();
    await page.clock.install();
    await page.goto(base + "#home");
    await page.waitForSelector(".shell-top");
    await page.clock.runFor(20_000);
    if (await page.locator(".signin-memo").count()) failures.push(`${where}: shown before 30 seconds`);
    await page.clock.runFor(16_000);
    if (!(await page.locator(".signin-memo").count())) { failures.push(`${where}: not shown after 36 seconds`); await context.close(); continue; }
    const focusInMemo = await page.evaluate(() => Boolean(document.activeElement?.closest(".signin-memo")));
    if (focusInMemo) failures.push(`${where}: took focus`);
    await page.locator(".shell-tab--desk").click();
    await page.clock.runFor(1_000);
    if (!(await page.evaluate(() => document.querySelector(".signin-memo")?.hidden))) failures.push(`${where}: stayed over the Desk`);
    await page.keyboard.press("Escape");
    await page.clock.runFor(8_000);
    if (await page.evaluate(() => document.querySelector(".signin-memo")?.hidden)) failures.push(`${where}: did not come back after the Desk closed`);
    await page.locator(".signin-memo .button.ghost").focus();
    await page.keyboard.press("Escape");
    await page.clock.runFor(500);
    const after = await page.evaluate(() => ({ memo: Boolean(document.querySelector(".signin-memo")), badge: document.activeElement?.classList.contains("agent-badge"), toast: document.querySelector(".paper-toast p")?.textContent ?? "" }));
    if (after.memo || !after.badge || !/3 days/.test(after.toast)) failures.push(`${where}: Escape left ${JSON.stringify(after)}`);
    await context.close();
    // Sign in from the memo: the ID card opens at the Badge Office; closed unfinished, it counts as a quiet Not now.
    const second = await browser.newContext({ viewport: { width, height }, colorScheme: theme, serviceWorkers: "block" });
    const tab = await second.newPage();
    await tab.clock.install();
    await tab.goto(base + "#home");
    await tab.waitForSelector(".shell-top");
    await tab.clock.runFor(36_000);
    await tab.locator(".signin-memo .button.primary").click();
    await tab.clock.runFor(500);
    const back = await tab.evaluate(() => ({ open: Boolean(document.querySelector("dialog.agent-card[open] .agent-card-face.is-back")), title: document.querySelector("#office-title")?.textContent ?? "" }));
    if (!back.open || !/on file/i.test(back.title)) failures.push(`${where}: Sign in did not open the Badge Office (${JSON.stringify(back)})`);
    await tab.keyboard.press("Escape");
    await tab.clock.runFor(500);
    const record = await tab.evaluate(() => JSON.parse(localStorage.getItem("paper-fu:signin-reminder-v1") ?? "null"));
    if (record?.notNow !== 1) failures.push(`${where}: closing the card unfinished did not count as Not now (${JSON.stringify(record)})`);
    await second.close();
  }
} finally {
  await browser.close();
  preview.kill();
  rmSync(dist, { recursive: true, force: true });
}
if (failures.length) { console.error(failures.join("\n")); process.exit(1); }
console.log("reminder check: 8 runs, all clear");
