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
