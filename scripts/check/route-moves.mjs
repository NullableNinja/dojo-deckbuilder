// Moving between pages keeps keyboard and screen-reader players with the page (A11Y-D25, with the screen transitions
// of app/shell/route-motion.ts), run by scripts/check/shell-check.mjs. On a 390 phone with a Level 30 save, from the
// Collection: the header's back arrow (a pop), the browser's Back to it again (a push) and, in the installed iOS app, a swipe
// from the left edge (a pop). After each, focus is on a node still in the page, and the new page is announced exactly
// once: its heading took focus, or the shell's live region named it. With motion, the moves ran as view transitions;
// under reduced motion, not one view transition started.
import { saveEntries, veteranSave } from "../measure/perf-audit.mjs";

/** Before the app runs: counts view transitions, and keeps every non-empty thing the route announcer says. */
function watchMoves() {
  window.__transitions = 0;
  window.__said = [];
  if (typeof document.startViewTransition === "function") {
    const start = document.startViewTransition.bind(document);
    document.startViewTransition = (update) => { window.__transitions += 1; return start(update); };
  }
  new MutationObserver(() => {
    const text = document.querySelector("[data-route-announcer]")?.textContent ?? "";
    if (text && window.__said.at(-1) !== text) window.__said.push(text);
  }).observe(document, { subtree: true, childList: true, characterData: true });
}

/** Where focus and the announcer stand once the move has settled. */
const settled = (page) => page.evaluate(() => {
  const heading = document.querySelector(".view-stage h1"), active = document.activeElement;
  return { heading: heading?.textContent?.trim() ?? "", onHeading: active === heading, detached: Boolean(active && !active.isConnected), said: [...window.__said], hash: location.hash };
});

/** Runs one move and checks that the new page was announced once, by focus or by the live region. */
async function checkMove(page, label, move, failures) {
  const before = await page.evaluate(() => ({ hash: location.hash, said: window.__said.length }));
  await move();
  await page.waitForFunction((hash) => location.hash !== hash, before.hash, { timeout: 5000 }).catch(() => { throw new Error(`${label}: the page did not change`); });
  await page.waitForTimeout(900);
  const after = await settled(page);
  const said = after.said.slice(before.said);
  if (after.detached) failures.push(`${label}: focus was left on a node the old page took with it`);
  if (!after.onHeading && said.length !== 1) failures.push(`${label}: the new page (${after.heading}) was announced ${said.length} times by the live region and its heading has no focus`);
  if (after.onHeading && said.length) failures.push(`${label}: the heading took focus and the live region spoke too (${said.join(" | ")})`);
  if (said.length === 1 && said[0] !== after.heading) failures.push(`${label}: the live region said "${said[0]}", not the new page "${after.heading}"`);
}

/** A swipe from the left edge with a real finger (CDP touch events, as the shell listens for touches). */
async function swipeFromLeftEdge(page) {
  const client = await page.context().newCDPSession(page);
  const touch = (type, x) => client.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y: 400, id: 1 }] });
  await touch("touchStart", 6);
  for (const x of [14, 30, 60, 100, 130]) await touch("touchMove", x);
  await touch("touchEnd", 130);
  await client.detach();
}

export async function checkRouteMoves(browser, base, failures) {
  let moves = 0;
  for (const motion of ["no-preference", "reduce"]) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: motion, serviceWorkers: "block" });
    await context.addInitScript((entries) => { for (const { key, value } of entries) if (!localStorage.getItem(key)) localStorage.setItem(key, value); }, saveEntries(veteranSave()));
    await context.addInitScript(watchMoves);
    // The installed iOS app: the only place the edge swipe is on.
    await context.addInitScript(() => Object.defineProperty(navigator, "standalone", { value: true }));
    const page = await context.newPage();
    const where = `390x844 ${motion === "reduce" ? "reduced motion" : "motion"}`;
    try {
      await page.goto(`${base}#collection`);
      await page.waitForSelector(".view-stage h1");
      await page.waitForTimeout(600);
      await checkMove(page, `${where}, back arrow from #collection`, () => page.locator(".shell-back:visible").first().click(), failures);
      // The arrow pushed #cards, so the browser's Back returns to #collection: a push by the page map.
      await checkMove(page, `${where}, browser Back to #collection`, () => page.goBack(), failures);
      await checkMove(page, `${where}, edge swipe from #collection`, () => swipeFromLeftEdge(page), failures);
      moves += 3;
      const transitions = await page.evaluate(() => window.__transitions);
      const supported = await page.evaluate(() => typeof document.startViewTransition === "function");
      if (motion === "reduce" && transitions) failures.push(`${where}: ${transitions} view transitions started under reduced motion`);
      if (motion !== "reduce" && supported && !transitions) failures.push(`${where}: no move ran as a view transition`);
    } catch (error) {
      failures.push(`${where}: ${String(error.message ?? error).split("\n")[0]}`);
    } finally {
      await context.close();
    }
  }
  return moves;
}
