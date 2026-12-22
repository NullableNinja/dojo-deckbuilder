// Phone screens stay one screen (mobile app-feel #1, app/ui/pf-screen.tsx), run by scripts/check/shell-check.mjs. On
// every route that is a fixed screen on a phone held upright, the page itself does not scroll, and the screen's action
// row is whole on screen above the thumb bar with nothing over it (a tap at its centre lands on it). A screen too short
// to fit falls back to the page flow (data-fit="flow"): the page may scroll then, but the pinned action must still be whole
// (a row the page leaves unpinned because it has nothing to do yet is exempt). A screen with no action row (Home) is
// checked for its scroll alone. Eight upright sizes (below), light and dark, with a Level 30 save so every screen is
// open; and Home's lazy folder still loads after the phone is turned.
import { saveEntries, veteranSave } from "../measure/perf-audit.mjs";

export const SCREEN_PAGES = ["#home", "#cases", "#collection", "#ladder", "#forge/fighter"];
// Tall phones, and short ones with their browser bars showing (iPhone SE and iPhone 15 in Safari, a small Android):
// on the short ones a screen may fall back to the page flow, but its action must still be on screen.
export const SCREEN_SIZES = [[320, 568], [375, 553], [360, 640], [390, 664], [320, 700], [360, 800], [390, 844], [412, 915]];

/**
 * Runs in the page: the screen's fit, or null when the route shows no screen. A screen with no action row (Home: its
 * lead card keeps its own button) is checked for its scroll alone: the page stays still and the body scrolls to its end.
 */
function measure() {
  const screen = document.querySelector(".pf-screen"), action = screen?.querySelector(".pf-screen-action");
  if (!screen) return null;
  const flow = screen.dataset.fit === "flow";
  const root = document.scrollingElement ?? document.documentElement;
  if (!action) {
    const body = screen.querySelector(":scope > .pf-screen-body");
    body.scrollTop = body.scrollHeight;
    const last = body.lastElementChild?.getBoundingClientRect(), end = body.getBoundingClientRect().bottom;
    const scrolls = flow || /(auto|scroll)/.test(getComputedStyle(body).overflowY);
    return { flow, noAction: true, pageScroll: Math.round(root.scrollHeight - innerHeight), reachesEnd: scrolls && (!last || last.bottom <= end + 1) };
  }
  const box = action.getBoundingClientRect(), bar = document.querySelector(".shell-bar")?.getBoundingClientRect().top ?? innerHeight;
  // The whole row, not just its middle: its four corners (2px in) and its centre must each land on the row (a floating
  // Top button once covered its right end on short phones).
  const points = [[box.left + 2, box.top + 2], [box.right - 2, box.top + 2], [box.left + 2, box.bottom - 2], [box.right - 2, box.bottom - 2], [box.left + box.width / 2, box.top + box.height / 2]];
  const covered = points.filter(([x, y]) => { const hit = document.elementFromPoint(x, y); return !hit || !action.contains(hit); }).map(([x, y]) => `${Math.round(x)},${Math.round(y)}`);
  // A fallback may leave a row that has nothing to do yet in the page (the Ladder's greyed Clock in before a pick).
  const waiting = flow && getComputedStyle(action).position !== "sticky";
  return { flow, waiting, pageScroll: Math.round(root.scrollHeight - innerHeight), top: Math.round(box.top), bottom: Math.round(box.bottom), bar: Math.round(bar), covered };
}

/**
 * A quick double tap on the Gold Stars fighter upgrade's File files one level, never a level and then its return (#453
 * review: Return once took File's place). Upright 390x844: File keeps its place, and a second tap within 400ms is ignored.
 */
async function checkDoubleTapFiles(browser, base, failures) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: "reduce", serviceWorkers: "block" });
  await context.addInitScript((entries) => { for (const { key, value } of entries) if (!localStorage.getItem(key)) localStorage.setItem(key, value); }, saveEntries(veteranSave()));
  const page = await context.newPage();
  await page.goto(base + "#forge/fighter");
  await page.waitForSelector(".pf-screen-action button.primary");
  await page.waitForTimeout(700);
  const read = () => page.evaluate(() => {
    const file = document.querySelector(".pf-screen-action button.primary"), box = file.getBoundingClientRect();
    return { stars: Number(document.querySelector(".pf-screen-head .forge-gold-chip")?.textContent.match(/\d+/)?.[0]), label: file.textContent.trim(), blocked: file.getAttribute("aria-disabled") === "true", x: box.left + box.width / 2, y: box.top + box.height / 2, top: Math.round(box.top) };
  });
  const before = await read();
  if (before.blocked || !(before.stars > 0)) failures.push(`390x844 #forge/fighter: no level to file for the double-tap check (${JSON.stringify(before)})`);
  else {
    await page.touchscreen.tap(before.x, before.y);
    await page.waitForTimeout(80);
    await page.touchscreen.tap(before.x, before.y);
    await page.waitForTimeout(700);
    const after = await read();
    if (after.stars !== before.stars - 1) failures.push(`390x844 #forge/fighter: a double tap on File changed ${before.stars} Gold Stars to ${after.stars}, not one level filed`);
    if (after.top !== before.top) failures.push(`390x844 #forge/fighter: File moved from y=${before.top} to y=${after.top} after a file`);
  }
  await context.close();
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
      if (fit.noAction) { if (!fit.reachesEnd) failures.push(`${where}: the screen's body does not scroll to its end`); continue; }
      if (fit.waiting) continue;
      if (fit.top < 0 || fit.bottom > fit.bar + 1) failures.push(`${where}: the action row is not whole above the thumb bar (${JSON.stringify(fit)})`);
      if (fit.covered.length) failures.push(`${where}: something covers the action row at ${fit.covered.join(" ")}`);
    }
    await context.close();
  }
  await checkDoubleTapFiles(browser, base, failures);
  return checked + await checkTurnBeforeLoad(browser, base, save, failures);
}

/**
 * Home's lower folder loads as it nears view, watched from the box that scrolls it (app/ui/use-near-viewport.ts). A
 * phone turned before it loads changes that box (a fixed screen upright, the page on its side): the folder must still
 * load once scrolled to, both ways round (the #446 review found it never did).
 */
async function checkTurnBeforeLoad(browser, base, save, failures) {
  const turns = [[[844, 390], [390, 844]], [[390, 844], [844, 390]]];
  for (const [from, to] of turns) {
    const context = await browser.newContext({ viewport: { width: from[0], height: from[1] }, isMobile: true, hasTouch: true, reducedMotion: "reduce", serviceWorkers: "block" });
    await context.addInitScript((entries) => { for (const { key, value } of entries) if (!localStorage.getItem(key)) localStorage.setItem(key, value); }, saveEntries(save));
    const page = await context.newPage();
    await page.goto(base + "#home");
    await page.waitForSelector(".mobile-dojo-home");
    await page.waitForTimeout(500);
    await page.setViewportSize({ width: to[0], height: to[1] });
    for (let tries = 0; tries < 6; tries += 1) {
      await page.waitForTimeout(400);
      await page.evaluate(() => { const body = document.querySelector(".pf-screen-body"); if (body && getComputedStyle(body).overflowY !== "visible") body.scrollTop = body.scrollHeight; window.scrollTo(0, document.documentElement.scrollHeight); });
      if (await page.evaluate(() => Boolean(document.querySelector(".home-folder")))) break;
    }
    if (!(await page.evaluate(() => Boolean(document.querySelector(".home-folder"))))) failures.push(`#home turned ${from.join("x")} to ${to.join("x")} before its folder loaded: the folder never loads`);
    await context.close();
  }
  return turns.length;
}
