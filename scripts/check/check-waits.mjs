// Waiting on a page by condition, for the browser checks (scripts/check/shell-check.mjs and its phases). A fixed pause
// held on a quiet machine but not with the other checks running beside it; these wait for what the check needs.

/** Polls `probe()` every 100 ms until it is true or `limitMs` pass; returns whether it came true. */
export async function until(page, probe, limitMs) {
  for (const started = Date.now(); Date.now() - started < limitMs; await page.waitForTimeout(100)) {
    if (await probe()) return true;
  }
  return probe();
}

/** Whether `selector` is on the page (at least one match). */
export const present = (page, selector) => async () => (await page.locator(selector).count()) > 0;

/** A phase's result, or `fallback` once it throws, with the throw filed under `name` so the other phases still finish. */
export const filedOnThrow = (phase, name, failures, fallback = 0) => phase.catch((error) => {
  failures.push(`${name}: ${String(error?.message ?? error).split("\n")[0]}`);
  return fallback;
});

/** How long the phone mat may keep moving before a check measures it anyway. */
const MAT_REST_MS = 5_000;

/**
 * Waits until the phone mat holds still: its finite animations have run (a cancelled one counts as done) and every
 * hand slot's box is the same 60 ms apart. A fan measured mid-motion reads a card as covered; on a busy CPU the
 * fixed pauses before each measure ran out first.
 */
export async function matAtRest(page) {
  await page.evaluate(() => Promise.allSettled((document.querySelector(".phone-mat")?.getAnimations({ subtree: true }) ?? []).filter((animation) => animation.effect?.getTiming().iterations !== Infinity).map((animation) => animation.finished)));
  const boxes = () => page.evaluate(() => [...document.querySelectorAll(".phone-mat .pm-fan .pm-slot, .phone-mat .pm-stand")].map((element) => { const box = element.getBoundingClientRect(); return `${box.x.toFixed(1)},${box.y.toFixed(1)},${box.width.toFixed(1)}`; }).join("|"));
  return until(page, async () => { const before = await boxes(); await page.waitForTimeout(60); return before === await boxes(); }, MAT_REST_MS);
}
