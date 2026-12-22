// Phone screens stay one screen (mobile app-feel #1, app/ui/pf-screen.tsx), run by scripts/check/shell-check.mjs. On
// every route that is a fixed screen on a phone held upright, the page itself does not scroll, and the screen's action
// row is whole on screen above the thumb bar with nothing over it (a tap at its centre lands on it). A screen too short
// to fit falls back to the page flow (data-fit="flow"): the page may scroll then, but the pinned action must still be whole. Eight
// upright sizes (below), light and dark, with a Level 30 save so every screen is open.
import { saveEntries, veteranSave } from "../measure/perf-audit.mjs";

// Each page to check, with a fixed clock where the screen depends on the day: Today's Daily Bout is a screen on a
// weekday (Tuesday, Dec 22 2026); on a Saturday its contract is the Night Shift and it is not (for this save, which
// has Story open; a player without Story keeps the Daily Bout, and the screen, on weekends too, as intended).
export const SCREEN_PAGES = [
  { hash: "#cases" },
  { hash: "#collection" },
  { hash: "#today", clock: "2026-12-22T10:00:00" },
  { hash: "#today", clock: "2026-12-26T10:00:00", screen: false },
];
// Tall phones, and short ones with their browser bars showing (iPhone SE and iPhone 15 in Safari, a small Android):
// on the short ones a screen may fall back to the page flow, but its action must still be on screen.
export const SCREEN_SIZES = [[320, 568], [375, 553], [360, 640], [390, 664], [320, 700], [360, 800], [390, 844], [412, 915]];

/** Runs in the page: the screen's fit, or null when the route shows no screen. */
function measure() {
  const screen = document.querySelector(".pf-screen"), action = screen?.querySelector(".pf-screen-action");
  if (!screen || !action) return null;
  const flow = screen.dataset.fit === "flow";
  const box = action.getBoundingClientRect(), bar = document.querySelector(".shell-bar")?.getBoundingClientRect().top ?? innerHeight;
  const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
  const root = document.scrollingElement ?? document.documentElement;
  return { flow, pageScroll: Math.round(root.scrollHeight - innerHeight), top: Math.round(box.top), bottom: Math.round(box.bottom), bar: Math.round(bar), reachable: Boolean(hit && action.contains(hit)) };
}

export async function checkPhoneScreens(browser, base, failures) {
  const save = veteranSave();
  let checked = 0;
  for (const [width, height] of SCREEN_SIZES) for (const theme of ["light", "dark"]) {
    const context = await browser.newContext({ viewport: { width, height }, colorScheme: theme, isMobile: true, hasTouch: true, reducedMotion: "reduce", serviceWorkers: "block" });
    await context.addInitScript((entries) => { for (const { key, value } of entries) if (!localStorage.getItem(key)) localStorage.setItem(key, value); }, saveEntries(save));
    const page = await context.newPage();
    for (const { hash, clock, screen = true } of SCREEN_PAGES) {
      await page.clock.setFixedTime(clock ? new Date(clock) : new Date());
      // A fresh document for each entry: the same address twice is a hash change, which would keep the last day's page.
      await page.goto("about:blank");
      await page.goto(base + hash);
      await page.waitForSelector(".shell-top");
      await page.waitForTimeout(700);
      const fit = await page.evaluate(measure);
      const where = `${width}x${height} ${theme} ${hash}${clock ? ` at ${clock}` : ""}`;
      if (!screen) { if (fit) failures.push(`${where}: a phone screen where the page should flow`); continue; }
      if (!fit) { failures.push(`${where}: no phone screen`); continue; }
      checked += 1;
      if (!fit.flow && fit.pageScroll > 8) failures.push(`${where}: the page scrolls ${fit.pageScroll}px under a fixed screen`);
      if (fit.top < 0 || fit.bottom > fit.bar + 1) failures.push(`${where}: the action row is not whole above the thumb bar (${JSON.stringify(fit)})`);
      if (!fit.reachable) failures.push(`${where}: something covers the action row`);
    }
    await context.close();
  }
  return checked;
}
