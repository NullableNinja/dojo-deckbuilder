// Daily's Fight button is in reach on two-column screens (Mobile-124), run by scripts/check/shell-check.mjs (reach
// part): at 1180x820, 1280x800 and 1440x900, light and dark, with a Level 30 save, the button's bottom sits at or above
// the top of the Thumb Tabs bar (or the bottom of the screen where there is no bar), and the "THE DAILY BOUT" heading
// is one line. A second line of heading once pushed Fight under the bar.
import { saveEntries, veteranSave } from "../measure/perf-audit.mjs";
import { routeDrawn } from "./check-waits.mjs";

export const DAILY_FIGHT_SIZES = [[1180, 820], [1280, 800], [1440, 900]];

/** Runs in the page: where Fight ends, where the room for it ends, and how many lines the heading takes. */
function measureFight() {
  const fight = document.querySelector(".daily-hero .bout-fight")?.getBoundingClientRect();
  const bar = document.querySelector(".shell-bar")?.getBoundingClientRect();
  const heading = document.querySelector(".daily-hero h1");
  const lines = heading ? Math.round(heading.getBoundingClientRect().height / parseFloat(getComputedStyle(heading).lineHeight)) : 0;
  return { fight: fight ? Math.round(fight.bottom) : null, room: Math.round(bar && bar.height ? bar.top : innerHeight), lines };
}

export async function checkDailyFightReach(browser, base, failures) {
  const save = veteranSave();
  let checked = 0;
  for (const [width, height] of DAILY_FIGHT_SIZES) for (const theme of ["light", "dark"]) {
    const where = `${width}x${height} ${theme} #today/daily`;
    const context = await browser.newContext({ viewport: { width, height }, colorScheme: theme, reducedMotion: "reduce", serviceWorkers: "block" });
    await context.addInitScript((entries) => { for (const { key, value } of entries) if (!localStorage.getItem(key)) localStorage.setItem(key, value); }, saveEntries(save));
    const page = await context.newPage();
    await page.goto(`${base}#today/daily`);
    if (!(await routeDrawn(page))) failures.push(`${where}: the page never drew its route`);
    await page.waitForSelector(".daily-hero .bout-fight", { timeout: 15_000 });
    await page.evaluate(() => document.fonts.ready);
    const { fight, room, lines } = await page.evaluate(measureFight);
    if (fight === null || fight > room) failures.push(`${where}: Fight ends at ${fight}px, under the Thumb Tabs bar at ${room}px`);
    if (lines !== 1) failures.push(`${where}: the heading takes ${lines} lines, not one`);
    checked += 1;
    await context.close();
  }
  return checked;
}
