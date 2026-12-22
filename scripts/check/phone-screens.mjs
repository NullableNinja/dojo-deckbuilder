// Phone screens stay one screen (mobile app-feel #1, app/ui/pf-screen.tsx), run by scripts/check/shell-check.mjs. On
// every route that is a fixed screen on a phone held upright, the page itself does not scroll, and the screen's action
// row is whole on screen above the thumb bar with nothing over it (a tap at its centre lands on it). Phones upright at
// 320, 360, 390 and 412, light and dark, with a Level 30 save so every screen is open.
import { saveEntries, veteranSave } from "../measure/perf-audit.mjs";

export const SCREEN_PAGES = ["#cases", "#collection"];
export const SCREEN_SIZES = [[320, 700], [360, 800], [390, 844], [412, 915]];

/** Runs in the page: the screen's fit, or null when the route shows no screen. */
function measure() {
  const screen = document.querySelector(".pf-screen"), action = screen?.querySelector(".pf-screen-action");
  if (!screen || !action || getComputedStyle(screen).display !== "grid") return null;
  const box = action.getBoundingClientRect(), bar = document.querySelector(".shell-bar")?.getBoundingClientRect().top ?? innerHeight;
  const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
  const root = document.scrollingElement ?? document.documentElement;
  return { pageScroll: Math.round(root.scrollHeight - innerHeight), top: Math.round(box.top), bottom: Math.round(box.bottom), bar: Math.round(bar), reachable: Boolean(hit && action.contains(hit)) };
}

export async function checkPhoneScreens(browser, base, failures) {
  const save = veteranSave();
  let checked = 0;
  for (const [width, height] of SCREEN_SIZES) for (const theme of ["light", "dark"]) {
    const context = await browser.newContext({ viewport: { width, height }, colorScheme: theme, isMobile: true, hasTouch: true, reducedMotion: "reduce", serviceWorkers: "block" });
    await context.addInitScript((entries) => { for (const { key, value } of entries) if (!localStorage.getItem(key)) localStorage.setItem(key, value); }, saveEntries(save));
    const page = await context.newPage();
    for (const hash of SCREEN_PAGES) {
      await page.goto(base + hash);
      await page.waitForSelector(".shell-top");
      await page.waitForTimeout(700);
      const fit = await page.evaluate(measure);
      const where = `${width}x${height} ${theme} ${hash}`;
      if (!fit) { failures.push(`${where}: no phone screen`); continue; }
      checked += 1;
      if (fit.pageScroll > 8) failures.push(`${where}: the page scrolls ${fit.pageScroll}px under a fixed screen`);
      if (fit.top < 0 || fit.bottom > fit.bar + 1) failures.push(`${where}: the action row is not whole above the thumb bar (${JSON.stringify(fit)})`);
      if (!fit.reachable) failures.push(`${where}: something covers the action row`);
    }
    await context.close();
  }
  return checked;
}
