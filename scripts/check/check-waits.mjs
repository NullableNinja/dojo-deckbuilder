// Waiting on a page by condition, for the browser checks (scripts/check/shell-check.mjs and its phases). A fixed pause
// held on a quiet machine and failed (or measured too early) on a busy one; these wait for what the check needs.

import { parseRoute } from "../../app/shell/routing.ts";

/** Polls `probe()` every 100 ms until it is true or `limitMs` pass; returns whether it came true. */
export async function until(page, probe, limitMs) {
  for (const started = Date.now(); Date.now() - started < limitMs; await page.waitForTimeout(100)) {
    if (await probe()) return true;
  }
  return probe();
}

/** Whether `selector` is on the page (at least one match). */
export const present = (page, selector) => async () => (await page.locator(selector).count()) > 0;

/** How long a page move may take to draw its route on a busy CPU. */
export const ROUTE_DRAWN_MS = 10_000;

/**
 * Waits until the app has drawn the address it is on (`data-app-route` is the page `parseRoute` reads from the
 * address, after any redirect). A hash move does not reload the page, so without this the last page's strip or dock
 * would answer the next page's wait at once.
 */
export const routeDrawn = (page) => until(page, async () => {
  const { hash, drawn } = await page.evaluate(() => ({ hash: location.hash, drawn: document.documentElement.dataset.appRoute }));
  return drawn === parseRoute(hash).page;
}, ROUTE_DRAWN_MS);

/** How long the phone mat may keep moving before a check measures it anyway. */
const MAT_REST_MS = 5_000;

/**
 * Waits until the phone mat holds still: its finite animations have run (a cancelled one counts as done) and every
 * hand slot's box is the same 60 ms apart. A fan measured mid-motion reads a card as covered; on a busy CPU the
 * fixed pauses before each measure ran out first.
 */
export async function matAtRest(page) {
  // A paused finite animation never finishes: give the animations the same limit as the boxes, then measure anyway.
  await page.evaluate((limitMs) => Promise.race([
    Promise.allSettled((document.querySelector(".phone-mat")?.getAnimations({ subtree: true }) ?? []).filter((animation) => animation.effect?.getTiming().iterations !== Infinity).map((animation) => animation.finished)),
    new Promise((resolve) => setTimeout(resolve, limitMs)),
  ]), MAT_REST_MS);
  const boxes = () => page.evaluate(() => [...document.querySelectorAll(".phone-mat .pm-fan .pm-slot, .phone-mat .pm-stand")].map((element) => { const box = element.getBoundingClientRect(); return `${box.x.toFixed(1)},${box.y.toFixed(1)},${box.width.toFixed(1)}`; }).join("|"));
  return until(page, async () => { const before = await boxes(); await page.waitForTimeout(60); return before === await boxes(); }, MAT_REST_MS);
}

/** How long a phone screen may take to draw on a busy CPU (app/ui/pf-screen.tsx). */
export const SCREEN_DRAWN_MS = 10_000;
