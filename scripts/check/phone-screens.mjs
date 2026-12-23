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
export const SCREEN_PAGES = [
  { hash: "#home" },
  { hash: "#cases" },
  { hash: "#collection" },
  { hash: "#collection/cards" },
  { hash: "#collection/supply" },
  { hash: "#collection/record" },
  { hash: "#collection/unlocks" },
  { hash: "#ladder" },
  { hash: "#forge/fighter" },
  { hash: "#play" },
  { hash: "#cards" },
  { hash: "#today", clock: "2026-12-22T10:00:00" },
  { hash: "#today", clock: "2026-12-26T10:00:00", screen: false },
  // The Learn group: each page is one screen, the whole page scrolling in its body.
  { hash: "#learn" },
  { hash: "#fundamentals" },
  { hash: "#fundamentals/practice" },
  { hash: "#quickstart" },
  { hash: "#rules" },
  // Personnel Files: every tab is one screen (Files already fitted; Seals and Archive scrolled the page).
  { hash: "#personnel" },
  { hash: "#personnel/seals" },
  { hash: "#personnel/archive" },
  // Search, before a query and with results to scroll.
  { hash: "#search" },
  { hash: "#search/merit" },
];
// Tall phones, and short ones with their browser bars showing (iPhone SE and iPhone 15 in Safari, a small Android):
// on the short ones a screen may fall back to the page flow, but its action must still be on screen.
export const SCREEN_SIZES = [[320, 568], [375, 553], [360, 640], [390, 664], [320, 700], [360, 800], [390, 844], [412, 915]];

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
 * A Story run in progress is an app screen on a phone held upright (mobile app-feel #1): the page does not scroll, the
 * head is short, the dock ends above the bar, and a sheet over the map (a space's card here) leaves the peg's square in
 * view above it (app/story/story-board.tsx usePegAboveSheets). Returns how many board views it checked.
 */
async function checkStoryBoard(browser, base, failures) {
  let checked = 0;
  for (const [width, height] of [[360, 800], [390, 844], [412, 915]]) for (const theme of ["light", "dark"]) {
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
  for (const [width, height] of [[360, 800], [390, 844], [412, 915]]) for (const theme of ["light", "dark"]) {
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
      // A page that should be a phone screen may take a while to load on a busy CPU: wait for its action row
      // (the measure below still fails one that never comes), then let it settle as before.
      if (screen && await until(page, present(page, ".pf-screen"), SCREEN_DRAWN_MS)) await until(page, present(page, ".pf-screen .pf-screen-action"), ACTION_DRAWN_MS);
      await page.waitForTimeout(700);
      const fit = await page.evaluate(measure);
      const where = `${width}x${height} ${theme} ${hash}${clock ? ` at ${clock}` : ""}`;
      if (!screen) { if (fit) failures.push(`${where}: a phone screen where the page should flow`); continue; }
      if (!fit) { failures.push(`${where}: no phone screen`); continue; }
      checked += 1;
      if (!fit.flow && fit.pageScroll > 8) failures.push(`${where}: the page scrolls ${fit.pageScroll}px under a fixed screen`);
      if (!fit.flow) roomBelow.record(`${theme} ${hash}${clock ? ` at ${clock}` : ""}`, `${width}x${height}`, fit.below);
      if (fit.noAction) { if (!fit.reachesEnd) failures.push(`${where}: the screen's body does not scroll to its end`); continue; }
      if (fit.waiting) continue;
      if (fit.top < 0 || fit.bottom > fit.bar + 1) failures.push(`${where}: the action row is not whole above the thumb bar (${JSON.stringify(fit)})`);
      if (fit.covered.length) failures.push(`${where}: something covers the action row at ${fit.covered.join(" ")}`);
    }
    await context.close();
  }
  roomBelow.report(failures);
  await checkDoubleTapFiles(browser, base, failures);
  await checkPlayRotation(browser, base, failures);
  checked += await checkStoryBoard(browser, base, failures);
  checked += await checkStoryPicker(browser, base, failures);
  checked += await checkScrollKept(browser, base, failures);
  checked += await checkSearchReturn(browser, base, failures);
  return checked + await checkTurnBeforeLoad(browser, base, save, failures);
}

/**
 * Back to a screen finds its body where it was (app/ui/pf-screen.tsx useScrollMemory): scroll the body, leave for another
 * page, come Back (upright 390x844 unless a case names a size). Some leaves go to a sub-route of the same page (#learn
 * to an examiner's lesson, #rules to a chapter), where the page stays mounted and only a screen keyed per entry starts
 * afresh and restores on the way back. Returns how many it checked.
 */
const SCROLL_KEPT = [["#learn", "#manual"], ["#learn", "#learn/training-alice"], ["#fundamentals", "#manual"], ["#fundamentals/practice", "#manual"], ["#quickstart", "#manual"], ["#rules", "#manual"], ["#rules", "#rules/2-components-card-types"],
  // A short phone, where the Archive tab has enough to scroll.
  ["#personnel/archive", "#manual", [360, 640]], ["#search/merit", "#manual"]];

async function checkScrollKept(browser, base, failures) {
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
async function checkSearchReturn(browser, base, failures) {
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
