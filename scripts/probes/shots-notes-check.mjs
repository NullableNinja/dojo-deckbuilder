#!/usr/bin/env node
// Browser check for the screenshot harness's note closing (scripts/probes/shots.mjs closePassingNotes): stacks passing
// notes on Home of a built site and requires every one closed, none left over the page and no timeout. Closing a note
// shifts the rest up the list, and the stack holds some back at 0 x 0 until there is room (Codex review on PR #89).
//
//   npm run build && node scripts/probes/shots-notes-check.mjs [--dist dist] [--notes 2]
import { resolve } from "node:path";
import { loadPlaywright, serveDist } from "../measure/perf-audit.mjs";
import { closePassingNotes } from "./shots.mjs";

const args = process.argv.slice(2);
const option = (name, fallback) => { const at = args.indexOf(name); return at >= 0 ? args[at + 1] : fallback; };
const notes = Number(option("--notes", 2));
const server = await serveDist(resolve(option("--dist", "dist")));
const browser = await loadPlaywright().chromium.launch();
let failed = false;
try {
  for (const count of [...new Set([2, notes])]) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.goto(`${server.origin}/dojo-deckbuilder/#home`);
    await page.waitForSelector(".shell-top");
    await page.waitForTimeout(1500);
    const titles = Array.from({ length: count }, (_, index) => `Shots check note ${index + 1}`);
    await page.evaluate((list) => { for (const title of list) window.dispatchEvent(new CustomEvent("paper-fu-toast", { detail: { title, duration: 60_000 } })); }, titles);
    await page.waitForTimeout(500);
    const closed = await closePassingNotes(page).catch((error) => { failed = true; return `failed: ${String(error.message ?? error).split("\n")[0]}`; });
    const left = await page.locator(".paper-toast-stack .paper-toast-close").count();
    const missing = Array.isArray(closed) ? titles.filter((title) => !closed.includes(title)) : titles;
    if (left || missing.length) failed = true;
    console.log(`${left || missing.length || !Array.isArray(closed) ? "✗" : "✓"} ${count} notes: closed ${JSON.stringify(closed)}, ${left} left on screen`);
    await page.close();
  }
} finally {
  await browser.close();
  server.close();
}
process.exitCode = failed ? 1 : 0;
