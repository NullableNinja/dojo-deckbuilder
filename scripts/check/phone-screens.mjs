// Phone screens stay one screen (mobile app-feel #1, app/ui/pf-screen.tsx), run by scripts/check/shell-check.mjs. On
// every route that is a fixed screen on a phone held upright, the page itself does not scroll, and the screen's action
// row is whole on screen above the thumb bar with nothing over it (a tap at its centre lands on it). A screen too short
// to fit falls back to the page flow (data-fit="flow"): the page may scroll then, but the pinned action must still be whole
// (a row the page leaves unpinned because it has nothing to do yet is exempt). Eight
// upright sizes (below), light and dark, with a Level 30 save so every screen is open.
import { saveEntries, veteranSave } from "../measure/perf-audit.mjs";

export const SCREEN_PAGES = ["#cases", "#collection", "#ladder", "#forge/fighter"];
// Tall phones, and short ones with their browser bars showing (iPhone SE and iPhone 15 in Safari, a small Android):
// on the short ones a screen may fall back to the page flow, but its action must still be on screen.
export const SCREEN_SIZES = [[320, 568], [375, 553], [360, 640], [390, 664], [320, 700], [360, 800], [390, 844], [412, 915]];

/** Runs in the page: the screen's fit, or null when the route shows no screen. */
function measure() {
  const screen = document.querySelector(".pf-screen"), action = screen?.querySelector(".pf-screen-action");
  if (!screen || !action) return null;
  const flow = screen.dataset.fit === "flow";
  const box = action.getBoundingClientRect(), bar = document.querySelector(".shell-bar")?.getBoundingClientRect().top ?? innerHeight;
  // The whole row, not just its middle: its four corners (2px in) and its centre must each land on the row (a floating
  // Top button once covered its right end on short phones).
  const points = [[box.left + 2, box.top + 2], [box.right - 2, box.top + 2], [box.left + 2, box.bottom - 2], [box.right - 2, box.bottom - 2], [box.left + box.width / 2, box.top + box.height / 2]];
  const covered = points.filter(([x, y]) => { const hit = document.elementFromPoint(x, y); return !hit || !action.contains(hit); }).map(([x, y]) => `${Math.round(x)},${Math.round(y)}`);
  const root = document.scrollingElement ?? document.documentElement;
  // A fallback may leave a row that has nothing to do yet in the page (the Ladder's greyed Clock in before a pick).
  const waiting = flow && getComputedStyle(action).position !== "sticky";
  return { flow, waiting, pageScroll: Math.round(root.scrollHeight - innerHeight), top: Math.round(box.top), bottom: Math.round(box.bottom), bar: Math.round(bar), covered };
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
      if (!fit.flow && fit.pageScroll > 8) failures.push(`${where}: the page scrolls ${fit.pageScroll}px under a fixed screen`);
      if (fit.waiting) continue;
      if (fit.top < 0 || fit.bottom > fit.bar + 1) failures.push(`${where}: the action row is not whole above the thumb bar (${JSON.stringify(fit)})`);
      if (fit.covered.length) failures.push(`${where}: something covers the action row at ${fit.covered.join(" ")}`);
    }
    await context.close();
  }
  return checked;
}
