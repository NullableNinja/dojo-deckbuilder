// The Play setup draws no random number (run by scripts/check/shell-check.mjs, mat part). What a win pays, a preview or
// any other forecast it shows as it renders must deal nothing: the duel that follows deals from Math.random, and the
// seeded checks (mat-stand.mjs, idle-hand.mjs) deal from a seeded one, so a draw on the way there gives the same build a
// different match. #603's win line did exactly that (forecastWinPay, now on a fixed seed). The app boots on Home, where
// its modules may draw what they like; then Play opens and each of its steps, and not one more number may be drawn.
import { saveEntries, veteranSave } from "../measure/perf-audit.mjs";

/** The views: a desktop's three steps, an upright phone and one held sideways (the phone's own Play). Each names the
 *  Play page it must show, and what proves its setup rendered: the desktop's steps and payroll, the phone's win line. */
const VIEWS = [
  { width: 1280, height: 900, phone: false, root: "main.play-desk", rendered: [".play-step__head button", ".setup-payroll", ".play-ready__note"] },
  { width: 390, height: 844, phone: true, root: "main.play-phone", rendered: [".play-phone-win-pay"] },
  { width: 844, height: 390, phone: true, root: "main.play-phone", rendered: [".play-phone-win-pay"] },
];
const SETTLE_MS = 1200;
/** How long Play may take to show its page; a view that never shows it fails rather than reading as no draws. */
const PLAY_DRAWN_MS = 20_000;

/** Runs before the page: counts each Math.random call and keeps where it came from. */
function countDraws(entries) {
  for (const { key, value } of entries) if (!localStorage.getItem(key)) localStorage.setItem(key, value);
  const random = Math.random;
  window.__draws = [];
  Math.random = () => { window.__draws.push(new Error().stack.split("\n").slice(2, 4).map((line) => line.trim()).join(" < ")); return random(); };
}

/** One view: the problems it found (none when Play rendered in full and drew nothing). */
async function viewProblems(page, base, { root, rendered }) {
  const crashes = [];
  page.on("pageerror", (error) => crashes.push(error.message));
  await page.goto(`${base}#home`);
  await page.waitForSelector(".shell-top");
  await page.waitForTimeout(SETTLE_MS);
  const booted = await page.evaluate(() => window.__draws.length);
  // Within the app, as a player goes: a hash change, never a reload.
  await page.evaluate(() => { location.hash = "#play"; });
  const shown = await page.waitForSelector(root, { timeout: PLAY_DRAWN_MS }).then(() => true, () => false);
  if (!shown) return [`Play never showed ${root}`, ...crashes.map((message) => `page error: ${message}`)];
  await page.waitForTimeout(SETTLE_MS);
  const openers = await page.locator(".play-step__head button").filter({ visible: true }).all();
  for (const opener of openers) {
    await opener.click();
    await page.waitForTimeout(SETTLE_MS / 2);
  }
  const problems = crashes.map((message) => `page error: ${message}`);
  for (const selector of rendered) if (!(await page.locator(selector).filter({ visible: true }).count())) problems.push(`the setup never rendered ${selector}`);
  const draws = await page.evaluate((from) => window.__draws.slice(from), booted);
  if (draws.length) problems.push(`the Play setup drew ${draws.length} random number(s) as it rendered (first from ${draws[0]})`);
  return problems;
}

export async function checkPlayDrawsNothing(browser, base, failures) {
  let views = 0;
  for (const view of VIEWS) {
    const context = await browser.newContext({ viewport: { width: view.width, height: view.height }, isMobile: view.phone, hasTouch: view.phone, reducedMotion: "reduce", serviceWorkers: "block" });
    await context.addInitScript(countDraws, saveEntries(veteranSave()));
    for (const problem of await viewProblems(await context.newPage(), base, view)) failures.push(`${view.width}x${view.height} #play: ${problem}`);
    views += 1;
    await context.close();
  }
  return views;
}
