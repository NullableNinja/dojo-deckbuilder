// Moving between pages keeps keyboard and screen-reader players with the page (A11Y-D25, with the screen transitions
// of app/shell/route-motion.ts), run by scripts/check/shell-check.mjs. On a 390 phone with a Level 30 save, with and
// without motion, each kind of move: the header's back arrow (a pop), the browser's Back (a push), a swipe from the left
// edge in the installed iOS app (a pop), a plain link on Home into a lazy page, and Back after a reload into a lazy
// page not loaded since. After each, focus is never left on <body> or a node the old page took with it, and the new
// screen is announced exactly once: its heading took focus, or the live region said the screen's name (the top bar's,
// app/shell/site-navigation.ts pageLabel), once. With motion the moves ran as view transitions; under reduced motion,
// not one view transition started.
import { saveEntries, veteranSave } from "../measure/perf-audit.mjs";
import { parseRoute } from "../../app/shell/routing.ts";
import { pageLabel } from "../../app/shell/site-navigation.ts";
import { notesFiledAsRead } from "../probes/shots.mjs";

/** Before the app runs: counts view transitions, and keeps EVERY non-empty thing the route announcer says. */
function watchMoves() {
  window.__transitions = 0;
  window.__said = [];
  if (typeof document.startViewTransition === "function") {
    const start = document.startViewTransition.bind(document);
    document.startViewTransition = (update) => { window.__transitions += 1; return start(update); };
  }
  new MutationObserver((records) => {
    const announcer = document.querySelector("[data-route-announcer]");
    if (!announcer || !records.some((record) => announcer.contains(record.target))) return;
    if (announcer.textContent) window.__said.push(announcer.textContent);
  }).observe(document, { subtree: true, childList: true, characterData: true });
}

/** Where focus and the announcer stand once the move has settled. */
const settled = (page) => page.evaluate(() => {
  const heading = document.querySelector(".view-stage h1"), active = document.activeElement;
  return {
    onHeading: active === heading,
    onBody: !active || active === document.body,
    detached: Boolean(active && !active.isConnected),
    focused: active ? `${active.tagName.toLowerCase()}.${String(active.className).split(" ")[0]}` : "nothing",
    said: [...window.__said],
    hash: location.hash,
  };
});

/** Runs one move and checks focus, and that the new screen was announced exactly once by focus or by its name. */
async function checkMove(page, label, move, failures) {
  const before = await page.evaluate(() => ({ hash: location.hash, said: window.__said.length }));
  await move();
  await page.waitForFunction((hash) => location.hash !== hash, before.hash, { timeout: 8000 }).catch(() => { throw new Error(`${label}: the page did not change`); });
  await page.waitForSelector(".view-stage h1", { timeout: 8000 }).catch(() => undefined);
  await page.waitForTimeout(900);
  const after = await settled(page);
  const said = after.said.slice(before.said);
  const name = pageLabel(parseRoute(after.hash).page);
  if (after.onBody || after.detached) failures.push(`${label}: focus was left on ${after.onBody ? "<body>" : "a node the old page took with it"}`);
  if (!after.onHeading && said.length !== 1) failures.push(`${label}: focus is on ${after.focused}, and the live region named the screen ${said.length} times (${said.join(" | ")})`);
  if (after.onHeading && said.length) failures.push(`${label}: the heading took focus and the live region spoke too (${said.join(" | ")})`);
  if (said.length === 1 && said[0] !== name) failures.push(`${label}: the live region said "${said[0]}", not the screen's name "${name}"`);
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

/** A plain link on Home into a page not loaded yet (no shell handler: the browser's own hash change). */
async function tapHomeLink(page) {
  const link = page.locator('main a[href="#today/jobs"]:visible').first();
  await link.scrollIntoViewIfNeeded();
  await link.click();
}

export async function checkRouteMoves(browser, base, failures) {
  let moves = 0;
  for (const motion of ["no-preference", "reduce"]) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: motion, serviceWorkers: "block" });
    // The one-time "cards were reprinted" sheet is filed as read: it loads late over Home and, on a slow run, takes the
    // tap meant for Home's link (it passed only while the tap came first).
    await context.addInitScript((entries) => { for (const { key, value } of entries) if (!localStorage.getItem(key)) localStorage.setItem(key, value); }, [...notesFiledAsRead(), ...saveEntries(veteranSave())]);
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
      // Read before the loads below, which start the page (and its count) afresh.
      const transitions = await page.evaluate(() => window.__transitions);
      const supported = await page.evaluate(() => typeof document.startViewTransition === "function");
      await page.goto(`${base}#home`);
      await page.waitForSelector(".view-stage h1");
      await page.waitForTimeout(600);
      await checkMove(page, `${where}, a link on Home to #today/jobs`, () => tapHomeLink(page), failures);
      await page.goBack();
      await page.waitForFunction(() => location.hash === "#home");
      await page.reload();
      await page.waitForSelector(".view-stage h1");
      await page.waitForTimeout(600);
      await checkMove(page, `${where}, Back after a reload to #today/jobs`, () => page.goBack(), failures);
      moves += 5;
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

/** "Not now" on a first-visit card (app/ui/hero-card.tsx) takes the focused button with the card: focus must land on
 *  the page's heading, never on <body>. Story's case picker and the Ladder's fighter pick, as a new player. */
export async function checkHeroDismiss(browser, base, failures) {
  let pages = 0;
  for (const hash of ["#campaigns/story", "#ladder"]) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: "reduce", serviceWorkers: "block" });
    const page = await context.newPage();
    const where = `390x844 ${hash}, first-visit card`;
    try {
      await page.goto(base + hash);
      const notNow = page.locator(".hero-card button", { hasText: "Not now" });
      await notNow.waitFor({ timeout: 10000 });
      await notNow.focus();
      await page.keyboard.press("Enter");
      await page.waitForSelector(".hero-card", { state: "detached" });
      await page.waitForTimeout(300);
      const focus = await page.evaluate(() => { const active = document.activeElement; return !active || active === document.body || !active.isConnected ? "<body>" : active.tagName.toLowerCase(); });
      if (focus !== "h1") failures.push(`${where}: after "Not now", focus is on ${focus}, not the page's heading`);
      pages += 1;
    } catch (error) {
      failures.push(`${where}: ${String(error.message ?? error).split("\n")[0]}`);
    } finally {
      await context.close();
    }
  }
  return pages;
}

/** A Personnel file opened from its folder, closed by the phone's Back (the address moves) and by Escape: focus goes back
 *  to the folder either way (A11Y-D31). */
export async function checkFileBack(browser, base, failures) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: "reduce", serviceWorkers: "block" });
  await context.addInitScript((entries) => { for (const { key, value } of entries) if (!localStorage.getItem(key)) localStorage.setItem(key, value); }, saveEntries(veteranSave()));
  const page = await context.newPage();
  let closes = 0;
  try {
    await page.goto(`${base}#personnel`);
    const folder = page.locator("main button.personnel-folder").first();
    await folder.waitFor({ timeout: 15000 });
    for (const how of ["Back", "Escape"]) {
      await folder.focus();
      await page.keyboard.press("Enter");
      await page.waitForSelector(".file-modal-dialog", { timeout: 8000 });
      await page.waitForTimeout(400);
      if (how === "Back") await page.goBack(); else await page.keyboard.press("Escape");
      await page.waitForTimeout(900);
      const back = await page.evaluate(() => Boolean(document.activeElement?.closest("button.personnel-folder")));
      if (!back) failures.push(`390x844 #personnel: a file closed by ${how} left focus on ${await page.evaluate(() => document.activeElement === document.body ? "<body>" : document.activeElement?.tagName)}, not its folder`);
      closes += 1;
    }
  } catch (error) {
    failures.push(`390x844 #personnel, a file closed by Back: ${String(error.message ?? error).split("\n")[0]}`);
  } finally {
    await context.close();
  }
  return closes;
}
