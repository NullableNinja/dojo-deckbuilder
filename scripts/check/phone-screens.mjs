// Phone screens stay one screen (mobile app-feel #1, app/ui/pf-screen.tsx), run by scripts/check/shell-check.mjs. On
// every route that is a fixed screen on a phone held upright, the page itself does not scroll, and the screen's action
// row is whole on screen above the thumb bar with nothing over it (a tap at its centre lands on it). A screen too short
// to fit falls back to the page flow (data-fit="flow"): the page may scroll then, but the pinned action must still be whole
// (a row the page leaves unpinned because it has nothing to do yet is exempt). A fixed screen also stretches with the
// phone: what it leaves above the thumb bar is the page's own margin, the same at every size (the Card Library once
// measured itself while its cards were loading and stayed short, leaving more room the taller the phone). A screen with no action row (the
// Card Library: a card is the action) is checked for its scroll alone. Eight upright sizes (below), light and dark, with
// a Level 30 save so every screen is open; and Home's lazy folder still loads after the phone is turned.
import { saveEntries, veteranSave } from "../measure/perf-audit.mjs";
import { present, until } from "./check-waits.mjs";

// Each page to check, with a fixed clock where the screen depends on the day: Today's Daily Bout is a screen on a
// weekday (Tuesday, Dec 22 2026); on a Saturday its contract is the Night Shift and it is not (for this save, which
// has Story open; a player without Story keeps the Daily Bout, and the screen, on weekends too, as intended).
// `action: true`: the screen has its own action row, so one that comes without it has lost it. Every other screen is a
// list or a reference whose body is the action, checked for its scroll alone.
export const SCREEN_PAGES = [
  { hash: "#home" },
  // On its side Boss Blitz keeps its two-column briefing: the screen has no room there.
  { hash: "#cases", action: true, sideways: false },
  { hash: "#collection", action: true },
  { hash: "#collection/cards", action: true },
  { hash: "#collection/wardrobe" },
  { hash: "#collection/supply" },
  { hash: "#collection/record" },
  { hash: "#collection/unlocks" },
  { hash: "#ladder", action: true },
  { hash: "#forge", action: true },
  { hash: "#forge/fighter", action: true },
  { hash: "#forge/improve" },
  { hash: "#forge/binder" },
  { hash: "#forge/recipes" },
  { hash: "#play", action: true },
  { hash: "#play/friend", action: true },
  { hash: "#today/daily", action: true, clock: "2026-12-22T10:00:00" },
  { hash: "#cards" },
  { hash: "#today/schedule", clock: "2026-12-22T10:00:00" },
  { hash: "#today/review", action: true },
  { hash: "#today/jobs" },
  { hash: "#settings/play" },
  { hash: "#manual" },
  { hash: "#personnel" },
  { hash: "#today", clock: "2026-12-22T10:00:00", action: true },
  { hash: "#today", clock: "2026-12-26T10:00:00", screen: false },
  // The Learn group: each page is one screen, the whole page scrolling in its body.
  { hash: "#learn" },
  { hash: "#fundamentals", action: true },
  { hash: "#fundamentals/practice" },
  { hash: "#quickstart" },
  { hash: "#rules" },
];
// Tall phones, and short ones with their browser bars showing (iPhone SE and iPhone 15 in Safari, a small Android):
// on the short ones a screen may fall back to the page flow, but its action must still be on screen.
export const SCREEN_SIZES = [[320, 568], [375, 553], [360, 640], [390, 664], [320, 700], [360, 800], [390, 844], [412, 915], [844, 390], [915, 412]];

/** The longest a view waits for a page to settle (the fixed wait it used to take every time). */
const SETTLE_MS = 700;

/**
 * Runs in the page: resolves once the phone screen has stopped fitting itself (its height and place, its action row's
 * place and height, the page's scroll height and the font load all unchanged over three frames, at least 250ms in), or
 * after `most` ms, so a quick page is measured as soon as everything the measure reads is still.
 */
function screenSettled(most) {
  return new Promise((resolve) => {
    const started = performance.now();
    let last = "", still = 0;
    const look = () => {
      const screen = document.querySelector(".pf-screen"), box = screen?.getBoundingClientRect();
      const action = screen?.querySelector(".pf-screen-action")?.getBoundingClientRect();
      const page = `${document.scrollingElement.scrollHeight}|${document.fonts.status}|${action ? `${Math.round(action.top)}|${Math.round(action.height)}` : "no action"}`;
      const now = screen ? `${screen.style.getPropertyValue("--pf-screen-height")}|${Math.round(box.top)}|${Math.round(box.height)}|${screen.dataset.fit ?? ""}|${page}` : "none";
      still = now === last ? still + 1 : 0;
      last = now;
      const waited = performance.now() - started;
      if ((still >= 3 && waited >= 250) || waited >= most) resolve();
      else requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
}

/** Runs `task` on each item, at most `size` at a time. */
async function inPool(items, size, task) {
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => { while (next < items.length) await task(items[next++]); }));
}

/**
 * The views a check runs: every size in light, where the geometry is measured (page scroll, whole action rows, pinned
 * rows, room above the bar), plus one dark sample (390x844 where the check has it, else its first size), as nothing
 * these checks measure depends on the theme; the dark sample still catches a dark-only layout break on every route.
 */
export function themedViews(sizes, sample = [390, 844]) {
  const dark = sizes.find(([width, height]) => width === sample[0] && height === sample[1]) ?? sizes[0];
  return [...sizes.map(([width, height]) => [width, height, "light"]), [dark[0], dark[1], "dark"]];
}

/**
 * Runs in the page: the screen's fit, or null when the route shows no screen. `below` is the room left between the
 * screen and the thumb bar. A screen with no action row (the Card Library: a card is the action) is checked for its
 * scroll alone: the page stays still and the body scrolls to its end.
 */
function measure() {
  const screen = document.querySelector(".pf-screen"), action = screen?.querySelector(".pf-screen-action");
  if (!screen) return null;
  const flow = screen.dataset.fit === "flow";
  const root = document.scrollingElement ?? document.documentElement;
  const bar = document.querySelector(".shell-bar")?.getBoundingClientRect().top ?? innerHeight;
  const below = Math.round(bar - screen.getBoundingClientRect().bottom);
  if (!action) {
    const body = screen.querySelector(":scope > .pf-screen-body");
    body.scrollTop = body.scrollHeight;
    const last = body.lastElementChild?.getBoundingClientRect(), end = body.getBoundingClientRect().bottom;
    const scrolls = flow || /(auto|scroll)/.test(getComputedStyle(body).overflowY);
    return { flow, noAction: true, below, pageScroll: Math.round(root.scrollHeight - innerHeight), reachesEnd: scrolls && (!last || last.bottom <= end + 1) };
  }
  const box = action.getBoundingClientRect();
  // The whole row, not just its middle: its four corners (2px in) and its centre must each land on the row (a floating
  // Top button once covered its right end on short phones).
  const points = [[box.left + 2, box.top + 2], [box.right - 2, box.top + 2], [box.left + 2, box.bottom - 2], [box.right - 2, box.bottom - 2], [box.left + box.width / 2, box.top + box.height / 2]];
  const covered = points.filter(([x, y]) => { const hit = document.elementFromPoint(x, y); return !hit || !action.contains(hit); }).map(([x, y]) => `${Math.round(x)},${Math.round(y)}`);
  // A fallback may leave a row that has nothing to do yet in the page (the Ladder's greyed Clock in before a pick).
  const waiting = flow && getComputedStyle(action).position !== "sticky";
  return { flow, waiting, below, pageScroll: Math.round(root.scrollHeight - innerHeight), top: Math.round(box.top), bottom: Math.round(box.bottom), bar: Math.round(bar), covered };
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

/**
 * Turning the phone keeps Play's ticket (#469 review: the ticket rendered in two trees, so each turn threw it away). The
 * same ticket node survives upright → sideways → upright, focus stays on the Game row, the open ability stays open, and
 * Escape from a sheet opened before a turn returns focus to the Game row (never to BODY).
 */
async function checkPlayRotation(browser, base, failures) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: "reduce", serviceWorkers: "block" });
  await context.addInitScript((entries) => { for (const { key, value } of entries) if (!localStorage.getItem(key)) localStorage.setItem(key, value); }, saveEntries(veteranSave()));
  const page = await context.newPage();
  await page.goto(base + "#play");
  await page.waitForSelector(".play-ticket-phone__ability button");
  await page.waitForTimeout(700);
  await page.locator(".play-ticket-phone__ability button").first().click();
  await page.evaluate(() => { window.__ticket = document.querySelector(".play-ticket-phone"); [...document.querySelectorAll(".play-ticket-phone__rows button")].find((row) => /Game/.test(row.textContent))?.focus(); });
  const look = () => page.evaluate(() => ({ same: window.__ticket === document.querySelector(".play-ticket-phone"), onGame: /Game/.test(document.activeElement?.textContent ?? "") && document.activeElement?.closest(".play-ticket-phone__rows") !== null, abilityOpen: document.querySelector(".play-ticket-phone__ability.is-open") !== null }));
  const turn = async (width, height) => { await page.setViewportSize({ width, height }); await page.waitForTimeout(700); };
  const expect = (state, when) => {
    if (!state.same) failures.push(`#play: turning the phone (${when}) threw the ticket away`);
    if (!state.onGame) failures.push(`#play: focus left the Game row (${when})`);
    if (!state.abilityOpen) failures.push(`#play: the open ability closed (${when})`);
  };
  await turn(844, 390); expect(await look(), "to sideways");
  await turn(390, 844); expect(await look(), "back upright");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(500);
  await turn(844, 390);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(500);
  expect(await look(), "Escape from the Game sheet after a turn");
  await context.close();
}

/** How long a phone screen may take to draw on a busy CPU, and then its action row; a screen with
 *  none (the Card Library: a card is the action) waits out the shorter limit only. */
const SCREEN_DRAWN_MS = 10_000;
const ACTION_DRAWN_MS = 1_500;

/**
 * Fight a Friend is one screen on a phone held upright (app/play/friends-screen.tsx): each way tab keeps the page still
 * with its action whole in the action row, and Open, portalled out of its form into that row, still belongs to the form
 * (its form attribute names the tab panel), so a pasted invite opens from there. Returns how many tab views it checked.
 */
async function checkFriendWays(browser, base, failures) {
  let checked = 0;
  for (const [width, height, theme] of themedViews([[360, 640], [390, 844]])) {
    const context = await browser.newContext({ viewport: { width, height }, colorScheme: theme, isMobile: true, hasTouch: true, reducedMotion: "reduce", serviceWorkers: "block" });
    await context.addInitScript((entries) => { for (const { key, value } of entries) if (!localStorage.getItem(key)) localStorage.setItem(key, value); }, saveEntries(veteranSave()));
    const page = await context.newPage();
    await page.goto(base + "#play/friend");
    await page.waitForSelector(".pf-screen-head .friend-ways");
    await page.waitForTimeout(700);
    for (const way of ["Pass & play", "By link", "Open invite"]) {
      await page.getByRole("tab", { name: way }).click();
      await page.waitForTimeout(400);
      const fit = await page.evaluate(measure);
      const where = `${width}x${height} ${theme} #play/friend ${way}`;
      checked += 1;
      if (!fit || fit.noAction) { failures.push(`${where}: no action row`); continue; }
      if (!fit.flow && fit.pageScroll > 8) failures.push(`${where}: the page scrolls ${fit.pageScroll}px under a fixed screen`);
      if (fit.top < 0 || fit.bottom > fit.bar + 1) failures.push(`${where}: the action row is not whole above the thumb bar (${JSON.stringify(fit)})`);
      if (fit.covered.length) failures.push(`${where}: something covers the action row at ${fit.covered.join(" ")}`);
    }
    const owner = await page.evaluate(() => document.querySelector(".pf-screen-action button[type=submit]")?.form?.querySelector("#duel-paste") ? "form" : "none");
    if (owner !== "form") failures.push(`${width}x${height} ${theme} #play/friend Open invite: Open in the action row does not submit the paste form`);
    await context.close();
  }
  return checked;
}

/**
 * Fight a Friend's desk and a code (#play/friend and #play/friend/<code>) are one page but two history entries: each is
 * its own screen body with its own scroll memory (the PfScreen is keyed by the address). Upright 360x640: the desk
 * scrolled 400px, an invite opened as a code shows its heading at the top of the body, and Back finds the desk at 400px.
 */
async function checkFriendCodeScroll(browser, base, failures) {
  const open = async () => {
    const context = await browser.newContext({ viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true, reducedMotion: "reduce", serviceWorkers: "block" });
    await context.addInitScript((entries) => { for (const { key, value } of entries) if (!localStorage.getItem(key)) localStorage.setItem(key, value); }, saveEntries(veteranSave()));
    const page = await context.newPage();
    await page.goto(base + "#play/friend");
    await page.waitForSelector(".pf-screen-head .friend-ways");
    await page.waitForTimeout(700);
    return { context, page };
  };
  const host = await open();
  await host.page.getByRole("tab", { name: "By link" }).click();
  await host.page.locator(".pf-screen-action button", { hasText: "Write the invite" }).click();
  await host.page.waitForSelector(".friend-postcard-link input");
  const code = (await host.page.inputValue(".friend-postcard-link input")).split("#play/friend/")[1];
  await host.context.close();
  const { context, page } = await open();
  const where = "360x640 #play/friend";
  await page.evaluate(() => { document.querySelector(".pf-screen-body").scrollTop = 400; });
  await page.waitForTimeout(400);
  const desk = await page.evaluate(() => document.querySelector(".pf-screen-body").scrollTop);
  await page.evaluate((invite) => { location.hash = `#play/friend/${invite}`; }, code);
  await page.waitForSelector("#challenge-title");
  await page.waitForTimeout(700);
  const opened = await page.evaluate(() => { const heading = document.querySelector("#challenge-title").getBoundingClientRect(), body = document.querySelector(".pf-screen-body"); return { scroll: Math.round(body.scrollTop), inView: heading.top >= body.getBoundingClientRect().top - 1 && heading.bottom <= body.getBoundingClientRect().bottom }; });
  if (!opened.inView || opened.scroll > 8) failures.push(`${where}: an invite opened from the scrolled desk starts ${opened.scroll}px down, its heading out of view`);
  await page.goBack();
  await page.waitForSelector(".pf-screen-head .friend-ways");
  await page.waitForTimeout(900);
  const back = await page.evaluate(() => Math.round(document.querySelector(".pf-screen-body").scrollTop));
  if (Math.abs(back - desk) > 4) failures.push(`${where}: Back from an invite finds the desk at ${back}px, not where it was (${desk}px)`);
  await context.close();
  return 1;
}

/**
 * The Job Board's contract sheet (app/today/job-board-page.tsx): on a phone held upright, Read brief opens the contract
 * as a sheet whose foot holds Fight, whole on screen and on top; Back closes the sheet, stays on the board and gives
 * focus back to Read brief. Returns how many sheets it checked.
 */
async function checkJobSheet(browser, base, failures) {
  let checked = 0;
  for (const [width, height, theme] of themedViews([[320, 568], [360, 640], [390, 844]])) {
    const context = await browser.newContext({ viewport: { width, height }, colorScheme: theme, isMobile: true, hasTouch: true, reducedMotion: "reduce", serviceWorkers: "block" });
    await context.addInitScript((entries) => { for (const { key, value } of entries) if (!localStorage.getItem(key)) localStorage.setItem(key, value); }, saveEntries(veteranSave()));
    const page = await context.newPage();
    const where = `${width}x${height} ${theme} #today/jobs sheet`;
    await page.goto(base + "#today/jobs");
    await page.waitForSelector(".pf-screen .job-more");
    await page.waitForTimeout(700);
    await page.locator(".job-more").first().click();
    await page.waitForTimeout(500);
    const fight = await page.evaluate(() => {
      const button = document.querySelector("dialog.job-sheet[open] .file-sheet-foot .job-start");
      if (!button) return null;
      const box = button.getBoundingClientRect(), hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
      return { top: Math.round(box.top), bottom: Math.round(box.bottom), height: Math.round(box.height), onTop: button.contains(hit) };
    });
    checked += 1;
    if (!fight) failures.push(`${where}: Read brief opened no sheet with Fight in its foot`);
    else {
      if (fight.top < 0 || fight.bottom > height + 1) failures.push(`${where}: Fight is not whole on screen (${JSON.stringify(fight)})`);
      if (!fight.onTop) failures.push(`${where}: something covers Fight in the sheet's foot`);
      if (fight.height < 44) failures.push(`${where}: Fight is ${fight.height}px tall, under 44px`);
    }
    await page.goBack();
    await page.waitForTimeout(600);
    const after = await page.evaluate(() => ({ open: Boolean(document.querySelector("dialog.job-sheet[open]")), hash: location.hash, focus: document.activeElement?.classList.contains("job-more") ?? false }));
    if (after.open || after.hash !== "#today/jobs") failures.push(`${where}: Back did not close the sheet onto the board (${JSON.stringify(after)})`);
    else if (!after.focus) failures.push(`${where}: closing the sheet did not give focus back to Read brief`);
    await context.close();
  }
  return checked;
}

/**
 * A contract's address (#today/jobs/<day>/<contract>, the verdict's "Back to this contract") on an upright phone opens its
 * sheet once: closed, a tab switch never reopens it. Closing it, by ✕ or by Back, gives focus to that contract's Read
 * brief with the row in view. Upright 390x844, light and dark, on the board's last contract. Returns the views checked.
 */
async function checkJobDeepLink(browser, base, failures) {
  let checked = 0;
  for (const theme of ["light", "dark"]) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: theme, isMobile: true, hasTouch: true, reducedMotion: "reduce", serviceWorkers: "block" });
    await context.addInitScript((entries) => { for (const { key, value } of entries) if (!localStorage.getItem(key)) localStorage.setItem(key, value); }, saveEntries(veteranSave()));
    const page = await context.newPage();
    await page.goto(base + "#today/jobs");
    await page.waitForSelector(".pf-screen .job-row h2");
    const id = await page.evaluate(() => [...document.querySelectorAll(".job-row h2")].at(-1).id.replace(/-title$/, ""));
    const parts = id.split("-"), address = `#today/jobs/${parts.slice(-3).join("-")}/${parts.slice(0, -3).join("-")}`;
    const where = `390x844 ${theme} ${address}`;
    const look = () => page.evaluate((title) => {
      const body = document.querySelector(".pf-screen-body").getBoundingClientRect(), focused = document.activeElement;
      const row = document.getElementById(title)?.closest(".job-row"), box = row?.getBoundingClientRect();
      return { sheet: Boolean(document.querySelector("dialog.job-sheet[open]")), onReadBrief: Boolean(row && focused?.classList.contains("job-more") && row.contains(focused)), inView: Boolean(box && box.top >= body.top - 1 && box.top < body.bottom - 40) };
    }, `${id}-title`);
    const closed = async (how) => {
      const state = await look();
      if (state.sheet) failures.push(`${where}: ${how} left the contract's sheet open`);
      else if (!state.onReadBrief || !state.inView) failures.push(`${where}: after ${how}, focus is not on the contract's Read brief with its row in view (${JSON.stringify(state)})`);
    };
    await page.goto("about:blank");
    await page.goto(base + address);
    await page.waitForSelector("dialog.job-sheet[open]");
    await page.waitForTimeout(500);
    await page.locator("dialog.job-sheet[open] .file-sheet-close").click();
    await page.waitForTimeout(500);
    await closed("✕");
    await page.getByRole("tab", { name: "Expiring" }).click();
    await page.waitForTimeout(300);
    await page.getByRole("tab", { name: "Today" }).click();
    await page.waitForTimeout(600);
    if ((await look()).sheet) failures.push(`${where}: a tab switch reopened the contract's sheet after it was closed`);
    await page.goto("about:blank");
    await page.goto(base + "#today");
    await page.waitForSelector(".shell-top");
    await page.evaluate((next) => { location.hash = next; }, address);
    await page.waitForSelector("dialog.job-sheet[open]");
    await page.waitForTimeout(500);
    await page.goBack();
    await page.waitForTimeout(800);
    await closed("Back");
    checked += 1;
    await context.close();
  }
  return checked;
}

/**
 * Back to a screen finds its body where it was (app/ui/pf-screen.tsx useScrollMemory): scroll the body, leave for another
 * page, come Back. Some leaves go to a sub-route of the same page (#learn to an examiner's lesson, #rules to a chapter),
 * where the page stays mounted and only a screen keyed per entry starts afresh and restores on the way back. Returns how
 * many it checked.
 */
const SCROLL_KEPT = [["#learn", "#manual"], ["#learn", "#learn/training-alice"], ["#fundamentals", "#manual"], ["#fundamentals/practice", "#manual"], ["#quickstart", "#manual"], ["#rules", "#manual"], ["#rules", "#rules/2-components-card-types"]];

async function checkScrollKept(browser, base, failures) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: "reduce", serviceWorkers: "block" });
  await context.addInitScript((entries) => { for (const { key, value } of entries) if (!localStorage.getItem(key)) localStorage.setItem(key, value); }, saveEntries(veteranSave()));
  const page = await context.newPage();
  const bodyScroll = () => page.evaluate(() => document.querySelector(".pf-screen-body")?.scrollTop ?? null);
  for (const [from, to] of SCROLL_KEPT) {
    const where = `390x844 ${from} Back from ${to}`;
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
 * Today's Jobs tab is a screen too (app/today/today-page.tsx), though it has no address of its own: on a phone held upright
 * (390x844, light and dark), the page stays still and the tab's body scrolls to its end. Returns the views checked.
 */
async function checkTodayJobsTab(browser, base, failures) {
  let checked = 0;
  for (const theme of ["light", "dark"]) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: theme, isMobile: true, hasTouch: true, reducedMotion: "reduce", serviceWorkers: "block" });
    await context.addInitScript((entries) => { for (const { key, value } of entries) if (!localStorage.getItem(key)) localStorage.setItem(key, value); }, saveEntries(veteranSave()));
    const page = await context.newPage();
    await page.clock.setFixedTime(new Date("2026-12-22T10:00:00"));
    await page.goto(base + "#today");
    await page.waitForSelector(".today-tabs [role=tab]");
    await page.locator(".today-tabs [role=tab]", { hasText: "Jobs" }).first().click();
    await page.waitForTimeout(700);
    const fit = await page.evaluate(measure);
    const where = `390x844 ${theme} #today Jobs tab`;
    checked += 1;
    if (!fit) failures.push(`${where}: no phone screen`);
    else if (!fit.flow && fit.pageScroll > 8) failures.push(`${where}: the page scrolls ${fit.pageScroll}px under a fixed screen`);
    else if (fit.noAction && !fit.reachesEnd) failures.push(`${where}: the tab's body does not scroll to its end`);
    await context.close();
  }
  return checked;
}

/**
 * A Story run in progress is an app screen on a phone held upright (mobile app-feel #1): the page does not scroll, the
 * head is short, the dock ends above the bar, and a sheet over the map (a space's card here) leaves the peg's square in
 * view above it (app/story/story-board.tsx usePegAboveSheets). Returns how many board views it checked.
 */
async function checkStoryBoard(browser, base, failures) {
  let checked = 0;
  for (const [width, height, theme] of themedViews([[360, 800], [390, 844], [412, 915]])) {
    const context = await browser.newContext({ viewport: { width, height }, colorScheme: theme, isMobile: true, hasTouch: true, reducedMotion: "reduce", serviceWorkers: "block" });
    await context.addInitScript((entries) => { for (const { key, value } of entries) if (!localStorage.getItem(key)) localStorage.setItem(key, value); }, saveEntries(veteranSave()));
    const page = await context.newPage();
    const where = `${width}x${height} ${theme} Story board`;
    await page.goto(base + "#campaigns");
    await page.getByRole("button", { name: /^(Open the first case|Continue|Resume|Play chapter)/i }).first().click();
    await page.waitForSelector(".saga-board-wrap");
    // The chapter's opening scene mounts a moment after the board: wait for it, and skip each scene while one is open.
    for (let wait = 0; wait < 10 && !(await page.locator("dialog.saga-stage[open]").count()); wait += 1) await page.waitForTimeout(300);
    for (let i = 0; i < 8 && await page.locator("dialog.saga-stage[open]").count(); i += 1) {
      await page.locator("dialog.saga-stage[open]").getByRole("button", { name: /^Skip scene$/i }).click();
      await page.waitForTimeout(500);
    }
    const gotIt = page.locator(".saga-strip").getByRole("button", { name: /^Got it$/i });
    if (await gotIt.count()) await gotIt.click();
    await page.waitForTimeout(700);
    const rest = await page.evaluate(() => {
      const box = (selector) => document.querySelector(selector)?.getBoundingClientRect();
      const root = document.scrollingElement ?? document.documentElement;
      return { pageScroll: Math.round(root.scrollHeight - innerHeight), head: Math.round(box(".saga-strip")?.height ?? 0), dock: Math.round(box(".saga-dock")?.bottom ?? 0), bar: Math.round(box(".shell-bar")?.top ?? innerHeight) };
    });
    if (rest.pageScroll > 8) failures.push(`${where}: the page scrolls ${rest.pageScroll}px under the board`);
    if (rest.head > 100) failures.push(`${where}: the head is ${rest.head}px tall (a short head is at most 100px)`);
    if (rest.dock > rest.bar + 1) failures.push(`${where}: the dock runs under the bar (${JSON.stringify(rest)})`);
    await page.locator(".saga-spaces button").first().click();
    await page.waitForSelector("dialog.saga-sheet[open] .saga-sheet-paper");
    await page.waitForTimeout(600);
    const sheet = await page.evaluate(() => {
      const peg = document.querySelector(".saga-peg img, .saga-peg i")?.getBoundingClientRect(), map = document.querySelector(".saga-board-wrap")?.getBoundingClientRect(), paper = document.querySelector("dialog.saga-sheet[open] .saga-sheet-paper")?.getBoundingClientRect();
      return peg && map && paper ? { peg: Math.round(peg.top + peg.height / 2), mapTop: Math.round(map.top), sheetTop: Math.round(paper.top) } : null;
    });
    if (!sheet) failures.push(`${where}: no peg or sheet to measure`);
    else if (sheet.peg < sheet.mapTop || sheet.peg > sheet.sheetTop) failures.push(`${where}: the peg's square is hidden by the sheet (${JSON.stringify(sheet)})`);
    checked += 1;
    await context.close();
  }
  return checked + await checkStoryBoardOnAuto(browser, base, failures);
}

/**
 * The iPhone SE in Safari (375x553) with Auto on: the head, the Stop bar and the dock leave the map little room, and a
 * sheet Auto stops at must still leave the peg's square in view above it (#491 review). Auto-path plays until the first
 * board sheet; the peg's centre must sit between the map's top and the sheet's.
 */
async function checkStoryBoardOnAuto(browser, base, failures) {
  const context = await browser.newContext({ viewport: { width: 375, height: 553 }, isMobile: true, hasTouch: true, reducedMotion: "reduce", serviceWorkers: "block" });
  await context.addInitScript((entries) => { for (const { key, value } of entries) if (!localStorage.getItem(key)) localStorage.setItem(key, value); }, saveEntries(veteranSave()));
  const page = await context.newPage();
  const where = "375x553 Story board on Auto";
  await page.goto(base + "#campaigns");
  await page.getByRole("button", { name: /^(Open the first case|Continue|Resume|Play chapter)/i }).first().click();
  await page.waitForSelector(".saga-board-wrap");
  for (let wait = 0; wait < 10 && !(await page.locator("dialog.saga-stage[open]").count()); wait += 1) await page.waitForTimeout(300);
  for (let i = 0; i < 8 && await page.locator("dialog.saga-stage[open]").count(); i += 1) {
    await page.locator("dialog.saga-stage[open]").getByRole("button", { name: /^Skip scene$/i }).click();
    await page.waitForTimeout(500);
  }
  await page.locator(".saga-dock input[type=radio]").nth(2).check({ force: true });
  let sheet = null;
  for (let tick = 0; tick < 120 && !sheet; tick += 1) {
    await page.waitForTimeout(500);
    if (await page.locator("dialog.saga-stage[open]").count()) { await page.locator("dialog.saga-stage[open]").getByRole("button", { name: /^Skip scene$/i }).click(); continue; }
    if (!(await page.locator(".saga-screen > dialog.saga-sheet[open]").count())) continue;
    await page.waitForTimeout(600);
    sheet = await page.evaluate(() => {
      const peg = document.querySelector(".saga-peg img, .saga-peg i")?.getBoundingClientRect(), map = document.querySelector(".saga-board-wrap")?.getBoundingClientRect(), paper = document.querySelector("dialog.saga-sheet[open] .saga-sheet-paper")?.getBoundingClientRect();
      return peg && map && paper ? { peg: Math.round(peg.top + peg.height / 2), mapTop: Math.round(map.top), sheetTop: Math.round(paper.top) } : null;
    });
  }
  if (!sheet) failures.push(`${where}: Auto reached no sheet within a minute`);
  else if (sheet.peg < sheet.mapTop || sheet.peg > sheet.sheetTop) failures.push(`${where}: the peg's square is hidden by the sheet (${JSON.stringify(sheet)})`);
  await context.close();
  return sheet ? 1 : 0;
}

/**
 * Story's case picker is an app screen on a phone held upright (mobile app-feel #1): the page does not scroll, the Play
 * row is whole above the bar, and scrolled to its end the case ends above that row, nothing under it. Returns how many
 * picker views it checked.
 */
/**
 * Runs in the page: what a tap cannot reach on the Story picker. The Play row at its four corners (2px in) and centre,
 * and every focusable control in the picker's scroller (the case, the rows after it, the Night Shift footer), each
 * scrolled into view in turn: the point at its centre must land on it, never on the Play row or anything else.
 */
function storyPickerCovered() {
  const scroller = document.querySelector(".saga-page"), dock = document.querySelector(".saga-arcs > .saga-sheet-actions.is-docked");
  if (!scroller || !dock) return ["the picker"];
  const reaches = (element, x, y) => { const hit = document.elementFromPoint(x, y); return Boolean(hit && (element === hit || element.contains(hit))); };
  const missed = [];
  const play = dock.getBoundingClientRect();
  const corners = [[play.left + 2, play.top + 2], [play.right - 2, play.top + 2], [play.left + 2, play.bottom - 2], [play.right - 2, play.bottom - 2], [play.left + play.width / 2, play.top + play.height / 2]];
  if (corners.some(([x, y]) => !reaches(dock, x, y))) missed.push("the Play row");
  // A control inside a closed <details> is not shown (only its summary is): nothing to reach until it opens.
  const shown = (control) => { const shut = control.closest("details:not([open])"); return !shut || Boolean(shut.querySelector(":scope > summary")?.contains(control)); };
  const controls = [...scroller.querySelectorAll("a[href], button, select, summary, [tabindex='0']")].filter((control) => !dock.contains(control) && shown(control) && control.getClientRects().length && !control.disabled);
  for (const control of controls) {
    control.scrollIntoView({ block: "center" });
    const box = control.getBoundingClientRect();
    if (!reaches(control, box.left + box.width / 2, box.top + box.height / 2)) missed.push(`"${(control.getAttribute("aria-label") || control.textContent || control.tagName).trim().slice(0, 40)}"`);
  }
  return missed;
}

async function checkStoryPicker(browser, base, failures) {
  let checked = 0;
  for (const [width, height, theme] of themedViews([[360, 800], [390, 844], [412, 915]])) {
    const context = await browser.newContext({ viewport: { width, height }, colorScheme: theme, isMobile: true, hasTouch: true, reducedMotion: "reduce", serviceWorkers: "block" });
    await context.addInitScript((entries) => { for (const { key, value } of entries) if (!localStorage.getItem(key)) localStorage.setItem(key, value); }, saveEntries(veteranSave()));
    const page = await context.newPage();
    const where = `${width}x${height} ${theme} Story picker`;
    await page.goto(base + "#campaigns/story");
    await page.waitForSelector(".saga-arcs");
    const notNow = page.getByRole("button", { name: /^Not now$/i });
    if (await notNow.count()) await notNow.first().click();
    await page.waitForTimeout(600);
    const fit = await page.evaluate(() => new Promise((resolve) => {
      const scroller = document.querySelector(".saga-page"), dock = document.querySelector(".saga-arcs > .saga-sheet-actions.is-docked");
      const root = document.scrollingElement ?? document.documentElement, bar = document.querySelector(".shell-bar")?.getBoundingClientRect().top ?? innerHeight;
      if (!scroller || !dock) { resolve(null); return; }
      const atRest = { pageScroll: Math.round(root.scrollHeight - innerHeight), dockTop: Math.round(dock.getBoundingClientRect().top), dockBottom: Math.round(dock.getBoundingClientRect().bottom), bar: Math.round(bar) };
      // The last of the case's own rows (the footer after the picker scrolls in once the Play row is passed).
      const rows = [...document.querySelector(".saga-arcs").children].filter((child) => !child.matches(".saga-sheet-actions") && child.getBoundingClientRect().height > 0);
      scroller.scrollTop = scroller.scrollHeight;
      requestAnimationFrame(() => {
        const last = rows.at(-1)?.getBoundingClientRect().bottom ?? 0, top = dock.getBoundingClientRect().top;
        resolve({ ...atRest, endGap: Math.round(top - last) });
      });
    }));
    if (!fit) failures.push(`${where}: no picker or Play row`);
    else {
      if (fit.pageScroll > 8) failures.push(`${where}: the page scrolls ${fit.pageScroll}px under the picker`);
      if (fit.dockTop < 0 || fit.dockBottom > fit.bar + 1) failures.push(`${where}: the Play row is not whole above the bar (${JSON.stringify(fit)})`);
      if (fit.endGap < 0) failures.push(`${where}: scrolled to its end, the case runs ${-fit.endGap}px under the Play row`);
    }
    const covered = await page.evaluate(storyPickerCovered);
    for (const name of covered) failures.push(`${where}: ${name} is under something (a tap there does not reach it)`);
    checked += 1;
    await context.close();
  }
  return checked;
}

export async function checkPhoneScreens(browser, base, failures) {
  const save = veteranSave();
  const roomBelow = sameRoomAtEverySize();
  let checked = 0;
  // Each view is its own context, three at a time: the checks wait on the page, never on the clock, so a busier CPU
  // only makes a view slower, never wrong.
  await inPool(themedViews(SCREEN_SIZES), 3, async ([width, height, theme]) => {
    const context = await browser.newContext({ viewport: { width, height }, colorScheme: theme, isMobile: true, hasTouch: true, reducedMotion: "reduce", serviceWorkers: "block" });
    await context.addInitScript((entries) => { for (const { key, value } of entries) if (!localStorage.getItem(key)) localStorage.setItem(key, value); }, saveEntries(save));
    const page = await context.newPage();
    for (const { hash, clock, screen: screenAnyWay = true, sideways = true, action = false } of SCREEN_PAGES) {
      const screen = screenAnyWay && (sideways || height > width);
      await page.clock.setFixedTime(clock ? new Date(clock) : new Date());
      // A fresh document for each entry: the same address twice is a hash change, which would keep the last day's page.
      await page.goto("about:blank");
      await page.goto(base + hash);
      await page.waitForSelector(".shell-top");
      // A page that should be a phone screen may take a while to load on a busy CPU: wait for its action row
      // (the measure below still fails one that never comes), then until the screen has stopped fitting itself.
      if (screen && await until(page, present(page, ".pf-screen"), SCREEN_DRAWN_MS)) await until(page, present(page, ".pf-screen .pf-screen-action"), ACTION_DRAWN_MS);
      if (screen) await page.evaluate(screenSettled, SETTLE_MS); else await page.waitForTimeout(SETTLE_MS);
      const fit = await page.evaluate(measure);
      const where = `${width}x${height} ${theme} ${hash}${clock ? ` at ${clock}` : ""}`;
      if (!screen) { if (fit) failures.push(`${where}: a phone screen where the page should flow`); continue; }
      if (!fit) { failures.push(`${where}: no phone screen`); continue; }
      checked += 1;
      if (!fit.flow && fit.pageScroll > 8) failures.push(`${where}: the page scrolls ${fit.pageScroll}px under a fixed screen`);
      // Upright and on its side are compared apart: a phone on its side has its own page margins.
      if (!fit.flow) roomBelow.record(`${theme} ${hash}${clock ? ` at ${clock}` : ""} ${width > height ? "on its side" : "upright"}`, `${width}x${height}`, fit.below);
      // A screen that has an action row and came without one would otherwise be checked for its scroll alone.
      if (fit.noAction && action) { failures.push(`${where}: the screen has no action row (its action is lost, or never drew)`); continue; }
      if (fit.noAction) { if (!fit.reachesEnd) failures.push(`${where}: the screen's body does not scroll to its end`); continue; }
      if (fit.waiting) continue;
      if (fit.top < 0 || fit.bottom > fit.bar + 1) failures.push(`${where}: the action row is not whole above the thumb bar (${JSON.stringify(fit)})`);
      if (fit.covered.length) failures.push(`${where}: something covers the action row at ${fit.covered.join(" ")}`);
    }
    await context.close();
  });
  roomBelow.report(failures);
  await checkDoubleTapFiles(browser, base, failures);
  await checkPlayRotation(browser, base, failures);
  checked += await checkTurnKeepsSheet(browser, base, failures);
  checked += await checkStoryBoard(browser, base, failures);
  checked += await checkStoryPicker(browser, base, failures);
  checked += await checkTodayJobsTab(browser, base, failures);
  checked += await checkFriendWays(browser, base, failures);
  checked += await checkFriendCodeScroll(browser, base, failures);
  checked += await checkJobSheet(browser, base, failures);
  checked += await checkJobDeepLink(browser, base, failures);
  checked += await checkScrollKept(browser, base, failures);
  return checked + await checkTurnBeforeLoad(browser, base, save, failures);
}

/** A screen's room above the thumb bar, by page and theme across the sizes: a spread of more than 2px is a screen that did not stretch. */
function sameRoomAtEverySize() {
  const seen = new Map();
  return {
    record: (page, size, below) => seen.set(page, [...(seen.get(page) ?? []), [size, below]]),
    report: (failures) => {
      for (const [page, sizes] of seen) {
        const rooms = sizes.map(([, below]) => below);
        if (Math.max(...rooms) - Math.min(...rooms) > 2) failures.push(`${page}: the screen leaves a different room above the thumb bar at each size (${sizes.map(([size, below]) => `${size} ${below}px`).join(", ")})`);
      }
    },
  };
}

/**
 * A phone on its side is a screen too (PF_SCREEN_QUERY), and a screen is one tree: turning the phone with a sheet open
 * keeps the sheet open, both ways round (the review of #511 and #513 found turns remounting a page and closing its
 * sheet). The Card Library's Filters sheet stands for every screen's sheets.
 */
async function checkTurnKeepsSheet(browser, base, failures) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: "reduce", serviceWorkers: "block" });
  await context.addInitScript((entries) => { for (const { key, value } of entries) if (!localStorage.getItem(key)) localStorage.setItem(key, value); }, saveEntries(veteranSave()));
  const page = await context.newPage();
  await page.goto(base + "#cards");
  await page.waitForSelector(".sp-filters-open");
  await page.waitForTimeout(500);
  await page.locator(".sp-filters-open").click();
  await page.waitForSelector("dialog.sp-filter-sheet[open]");
  const turns = [[844, 390, "to its side"], [390, 844, "back upright"]];
  for (const [width, height, when] of turns) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(700);
    if (!(await page.locator("dialog.sp-filter-sheet[open]").count())) failures.push(`#cards: turning the phone ${when} closed the open Filters sheet`);
  }
  await context.close();
  return turns.length;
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
