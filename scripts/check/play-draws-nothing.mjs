// The Play setup draws no random number (run by scripts/check/shell-check.mjs, mat part). What a win pays, a preview or
// any other forecast it shows as it renders must deal nothing: the duel that follows deals from Math.random, and the
// seeded checks (mat-stand.mjs, idle-hand.mjs) deal from a seeded one, so a draw on the way there gives the same build a
// different match. #603's win line did exactly that (forecastWinPay, now on a fixed seed). The app boots on Home, where
// its modules may draw what they like; then Play opens and each of its steps, and not one more number may be drawn.
import { saveEntries, veteranSave } from "../measure/perf-audit.mjs";

/** The views: a desktop's three steps, an upright phone and one held sideways (the phone's own Play). */
const VIEWS = [{ width: 1280, height: 900, phone: false }, { width: 390, height: 844, phone: true }, { width: 844, height: 390, phone: true }];
const SETTLE_MS = 1200;

/** Runs before the page: counts each Math.random call and keeps where it came from. */
function countDraws(entries) {
  for (const { key, value } of entries) if (!localStorage.getItem(key)) localStorage.setItem(key, value);
  const random = Math.random;
  window.__draws = [];
  Math.random = () => { window.__draws.push(new Error().stack.split("\n").slice(2, 4).map((line) => line.trim()).join(" < ")); return random(); };
}

export async function checkPlayDrawsNothing(browser, base, failures) {
  let views = 0;
  for (const { width, height, phone } of VIEWS) {
    const context = await browser.newContext({ viewport: { width, height }, isMobile: phone, hasTouch: phone, reducedMotion: "reduce", serviceWorkers: "block" });
    await context.addInitScript(countDraws, saveEntries(veteranSave()));
    const page = await context.newPage();
    await page.goto(`${base}#home`);
    await page.waitForSelector(".shell-top");
    await page.waitForTimeout(SETTLE_MS);
    const booted = await page.evaluate(() => window.__draws.length);
    // Within the app, as a player goes: a hash change, never a reload.
    await page.evaluate(() => { location.hash = "#play"; });
    await page.waitForSelector(".play-desk, .play-phone, .play-step", { timeout: 20000 }).catch(() => undefined);
    await page.waitForTimeout(SETTLE_MS);
    for (const opener of await page.locator(".play-step__head button").filter({ visible: true }).all()) {
      await opener.click();
      await page.waitForTimeout(SETTLE_MS / 2);
    }
    const draws = await page.evaluate((from) => window.__draws.slice(from), booted);
    if (draws.length) failures.push(`${width}x${height} #play: the Play setup drew ${draws.length} random number(s) as it rendered (first from ${draws[0]})`);
    views += 1;
    await context.close();
  }
  return views;
}
