// Shots of a standing card in the phone hand (7 and 6 cards), for a built dist. Usage: node stand-shots.mjs <repo> <dist> <outDir>
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const [repo, dist, out] = process.argv.slice(2);
const { loadPlaywright, serveDist, veteranSave } = await import(`${repo}/scripts/measure/perf-audit.mjs`);
const { shotContext, SIZES } = await import(`${repo}/scripts/probes/shots.mjs`);
const INTRO = "button.face-off-go, button.scene-reveal-dismiss, button:has-text('Back to the mat')";
const opts = { scale: 2, seed: 20261218, date: "2026-12-14T15:00:00Z", live: false, motion: false, launch: null, markLandscape: false };
async function clickIfShown(page, selector, timeout) {
  const target = page.locator(selector).filter({ visible: true }).first();
  try { await target.waitFor({ timeout }); } catch (error) { if (error.name === "TimeoutError") return false; throw error; }
  await target.click(); return true;
}
async function openDuelInYell(page, base) {
  await page.goto(`${base}#play`);
  await page.locator("button:has-text('Start duel')").filter({ visible: true }).first().click({ timeout: 20000 });
  for (let step = 0; step < 4; step += 1) { await page.waitForTimeout(1200); await clickIfShown(page, INTRO, 1200); }
  for (let step = 0; step < 4; step += 1) {
    const moved = await page.evaluate(() => { const dock = (t) => document.querySelector(`.phone-mat .pm-dock [data-tour="${t}"]`); const b = dock("dock-to-yell") ?? dock("dock-decline"); b?.click(); return Boolean(b); });
    if (!moved) return;
    await page.waitForTimeout(1200); await clickIfShown(page, INTRO, 500);
  }
}
async function playOne(page) {
  await page.evaluate(() => document.querySelector(".phone-mat .pm-fan .pm-slot.is-playable .pm-card")?.click());
  await page.waitForTimeout(700);
  await page.evaluate(() => document.querySelector('.phone-mat .pm-dock [data-tour="dock-use"]')?.click());
  await page.waitForTimeout(1200);
}
const measure = () => { const hand = document.querySelector(".phone-mat .pm-hand"), fan = hand.querySelector(".pm-fan"); return { cardWidth: getComputedStyle(hand).getPropertyValue("--pm-card-w"), fanHeight: fan.getBoundingClientRect().height, loose: hand.dataset.fit ?? null, cards: fan.querySelectorAll(".pm-slot").length }; };
const server = await serveDist(dist);
const { chromium } = loadPlaywright();
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH });
const saved = veteranSave(), report = [];
mkdirSync(out, { recursive: true });
try {
  for (const size of SIZES.filter((one) => ["phone-360", "phone-390", "phone-412"].includes(one.name))) for (const theme of ["light", "dark"]) {
    const context = await shotContext(browser, { size, theme, saved, opts });
    const page = await context.newPage();
    await openDuelInYell(page, server.origin + (server.base ?? "/dojo-deckbuilder/"));
    for (const count of [7, 6]) {
      while (await page.locator(".phone-mat .pm-fan .pm-slot").count() > count) await playOne(page);
      await page.evaluate(() => document.activeElement?.blur());
      const idle = await page.evaluate(measure);
      await page.evaluate(() => document.querySelector(".phone-mat .pm-fan .pm-slot:not(.is-behind) .pm-card")?.click());
      await page.waitForTimeout(900);
      await page.evaluate(() => document.activeElement?.blur());
      await page.waitForTimeout(200);
      const standing = await page.evaluate(measure);
      const file = `stand-${count}-${size.name}-${theme}.png`;
      await page.screenshot({ path: join(out, file), caret: "hide", animations: "disabled" });
      report.push({ file, theme, size: size.name, idle, standing, applied: await page.evaluate(() => document.documentElement.dataset.theme) });
      await page.evaluate(() => document.querySelector(".phone-mat .pm-fan .pm-slot.is-selected .pm-card")?.click());
      await page.waitForTimeout(700);
    }
    await context.close();
  }
} finally { await browser.close(); await server.close?.(); }
writeFileSync(join(out, "measure.json"), JSON.stringify(report, null, 1));
for (const r of report) console.log(r.file, r.applied, "idle", r.idle.cards, r.idle.cardWidth, r.idle.fanHeight, r.idle.loose, "standing", r.standing.cards, r.standing.cardWidth, r.standing.fanHeight, r.standing.loose);
