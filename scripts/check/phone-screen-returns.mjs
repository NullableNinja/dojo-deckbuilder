// Back to a phone screen (app/ui/pf-screen.tsx), run by scripts/check/phone-screens.mjs: the body comes back scrolled where
// it was, on a page of its own and on a sub-route of a page that stays mounted, and Search returns focus to the result
// that was opened (app/shell/search-return.ts), with the box and first result clear of the keyboard.
import { saveEntries, veteranSave } from "../measure/perf-audit.mjs";
import { present, SCREEN_DRAWN_MS, until } from "./check-waits.mjs";

/**
 * Back to a screen finds its body where it was (app/ui/pf-screen.tsx useScrollMemory): scroll the body, leave for another
 * page, come Back (upright 390x844 unless a case names a size). Some leaves go to a sub-route of the same page (#learn
 * to an examiner's lesson, #rules to a chapter), where the page stays mounted and only a screen keyed per entry starts
 * afresh and restores on the way back. Returns how many it checked.
 */
const SCROLL_KEPT = [["#learn", "#manual"], ["#learn", "#learn/training-alice"], ["#fundamentals", "#manual"], ["#fundamentals/practice", "#manual"], ["#quickstart", "#manual"], ["#rules", "#manual"], ["#rules", "#rules/2-components-card-types"],
  // A short phone, where the Archive tab has enough to scroll.
  ["#personnel/archive", "#manual", [360, 640]], ["#search/merit", "#manual"]];

export async function checkScrollKept(browser, base, failures) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: "reduce", serviceWorkers: "block" });
  await context.addInitScript((entries) => { for (const { key, value } of entries) if (!localStorage.getItem(key)) localStorage.setItem(key, value); }, saveEntries(veteranSave()));
  const page = await context.newPage();
  const bodyScroll = () => page.evaluate(() => document.querySelector(".pf-screen-body")?.scrollTop ?? null);
  for (const [from, to, [width, height] = [390, 844]] of SCROLL_KEPT) {
    await page.setViewportSize({ width, height });
    const where = `${width}x${height} ${from} Back from ${to}`;
    await page.goto("about:blank");
    await page.goto(base + from);
    if (!(await until(page, present(page, ".pf-screen-body"), SCREEN_DRAWN_MS))) { failures.push(`${where}: no phone screen`); continue; }
    await page.waitForTimeout(700);
    const left = await page.evaluate(() => { const body = document.querySelector(".pf-screen-body"); body.scrollTop = Math.min(300, body.scrollHeight - body.clientHeight); return body.scrollTop; });
    await page.waitForTimeout(400); // the screen saves its scroll once the body has been still for 150ms
    if (left < 100) { failures.push(`${where}: the body scrolls only ${left}px, too little to check`); continue; }
    await page.evaluate((hash) => { window.location.hash = hash; }, to);
    await page.waitForTimeout(900);
    await page.goBack();
    await page.waitForTimeout(1000);
    const back = await bodyScroll();
    if (back === null || Math.abs(back - left) > 2) failures.push(`${where}: the body came back at ${back}px, not ${left}px`);
  }
  await context.close();
  return SCROLL_KEPT.length;
}

/**
 * Back to #search from a result (app/shell/search-return.ts, the UX desk's #565 review): the results come back scrolled
 * where they were and focus returns to the opened result, on screen, never to the search box scrolled out of view. A
 * fresh visit focuses the box, which is on screen, and with the keyboard up the box and the first result stay whole.
 * Returns how many it checked.
 */
export async function checkSearchReturn(browser, base, failures) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: "reduce", serviceWorkers: "block" });
  await context.addInitScript((entries) => { for (const { key, value } of entries) if (!localStorage.getItem(key)) localStorage.setItem(key, value); }, saveEntries(veteranSave()));
  const page = await context.newPage();
  const where = "390x844 #search/merit";
  const focusSeen = () => page.evaluate(() => {
    const active = document.activeElement, body = document.querySelector(".pf-screen-body"), box = active?.getBoundingClientRect(), room = body?.getBoundingClientRect();
    return { result: active?.dataset?.result ?? null, input: active?.id === "dojo-search-page-input", scroll: Math.round(body?.scrollTop ?? -1), shown: Boolean(box && room && box.top >= room.top - 1 && box.bottom <= room.bottom + 1) };
  });
  await page.goto(base + "#search/merit");
  await page.waitForSelector(".pf-screen-body .search-result-card");
  await page.waitForTimeout(700);
  const fresh = await focusSeen();
  if (!fresh.input || !fresh.shown) failures.push(`${where}: a fresh visit does not focus the search box on screen (${JSON.stringify(fresh)})`);
  // The keyboard up (the window 300px shorter, as Chrome on Android resizes it): the box and the first result stay whole
  // above the thumb bar.
  await page.setViewportSize({ width: 390, height: 544 });
  await page.waitForTimeout(700);
  const typing = await page.evaluate(() => {
    const bar = document.querySelector(".shell-bar")?.getBoundingClientRect().top ?? innerHeight, whole = (selector) => { const box = document.querySelector(selector)?.getBoundingClientRect(); return Boolean(box && box.top >= 0 && box.bottom <= bar + 1); };
    return { box: whole(".search-page-input input"), first: whole(".search-result-card") };
  });
  if (!typing.box || !typing.first) failures.push(`390x844 with the keyboard up #search/merit: ${typing.box ? "" : "the search box "}${typing.first ? "" : "the first result "}is not whole above the thumb bar`);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(700);
  const opened = await page.evaluate(() => {
    const body = document.querySelector(".pf-screen-body");
    body.scrollTop = 250;
    const room = body.getBoundingClientRect();
    return [...body.querySelectorAll(".search-result-card")].find((card) => card.getBoundingClientRect().top >= room.top)?.dataset.result ?? null;
  });
  await page.waitForTimeout(400); // the screen saves its scroll once the body has been still for 150ms
  if (!opened) { failures.push(`${where}: no result in view at 250px`); await context.close(); return 1; }
  await page.locator(`.search-result-card[data-result="${opened.replace(/"/g, '\\"')}"]`).tap();
  await page.waitForTimeout(900);
  await page.goBack();
  await page.waitForTimeout(1000);
  const back = await focusSeen();
  if (back.scroll !== 250) failures.push(`${where}: Back from a result restored the results to ${back.scroll}px, not 250px`);
  if (back.result !== opened || !back.shown) failures.push(`${where}: Back from "${opened}" left focus ${back.input ? "on the search box" : `on ${back.result ?? "something else"}`}${back.shown ? "" : ", out of view"}`);
  await context.close();
  return 1;
}
