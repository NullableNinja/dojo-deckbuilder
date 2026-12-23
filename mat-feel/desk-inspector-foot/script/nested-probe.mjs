// Nested dialogs probe: Escape in a card inspector opened from the desk, on the table desk and the phone desk.
//   node nested-probe.mjs <worktree> <dist>
import { resolve } from "node:path";
const [WT, dist] = process.argv.slice(2);
const { serveDist, loadPlaywright, saveEntries, veteranSave } = await import(`${WT}/scripts/measure/perf-audit.mjs`);
const shots = await import(`${WT}/scripts/probes/shots.mjs`);
const desk = await import(`${WT}/scripts/check/desk-market.mjs`);
const server = await serveDist(resolve(dist));
const base = `${server.origin}${server.base}`;
const { chromium } = loadPlaywright();
const browser = await chromium.launch();
const launch = desk.launchAtOwnAscend();
const state = (page, deskSel) => page.evaluate((sel) => ({ inspector: Boolean(document.querySelector(".universal-card-inspector")), desk: Boolean(document.querySelector(sel)), focused: document.activeElement?.getAttribute("aria-label") ?? document.activeElement?.textContent?.trim().slice(0, 40) }), deskSel);
for (const [name, width, height, opener, deskSel] of [["table", 1180, 820, ".ascend-market-grid .play-card-inspect", ".ascend-desk"], ["phone", 390, 844, ".pm-desk-card", ".pm-desk[open]"]]) {
  const context = await browser.newContext({ viewport: { width, height }, reducedMotion: "reduce", serviceWorkers: "block", isMobile: name === "phone", hasTouch: name === "phone" });
  await context.addInitScript(([entries, key, request]) => { for (const { key: k, value } of entries) localStorage.setItem(k, value); if (!sessionStorage.getItem("l")) { sessionStorage.setItem(key, request); sessionStorage.setItem("l", "1"); } }, [[...saveEntries(veteranSave()), shots.REPRINT_NOTE_READ], "paper-fu:paper-fu-launch-v1", JSON.stringify(launch)]);
  const page = await context.newPage();
  await page.goto(`${base}#play`); await shots.settle(page); await shots.passMatchIntro(page); await shots.closePassingNotes(page);
  await page.waitForSelector(opener, { timeout: 20000 });
  const button = page.locator(opener).first();
  const label = await button.getAttribute("aria-label");
  await button.click();
  await page.waitForSelector(".universal-card-inspector", { timeout: 20000 });
  await page.keyboard.press("Escape"); await page.waitForTimeout(400);
  const first = await state(page, deskSel);
  await page.keyboard.press("Escape"); await page.waitForTimeout(400);
  const second = await state(page, deskSel);
  console.log(name, JSON.stringify({ label, first, second }));
  await context.close();
}
await browser.close(); server.close();
