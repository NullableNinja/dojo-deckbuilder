// Pinned docks never hide a focused control (A11Y-K1), run by scripts/check/shell-check.mjs. On every page with a dock
// pinned above the thumb bar, Tab walks through the controls that come before the dock, as a keyboard player would, and
// each one must land whole between the top bar and the dock: the shell's scroll padding grows by the dock's
// --pf-pinned-dock-height (app/shell/shell.css). Phones upright at 360, 390 and 412, one held sideways (844x390, a
// real viewport: never a full-page shot, which is not sideways), a tablet and two wider screens where docks still pin
// (Case Files and the Ladder to 860px, Play's fixed ready bar), with a Level 30 save so every page is open. Phones run in
// light and dark; the wider screens in light only, since a dock's geometry is layout, not colour (lead's call: the phase
// must stay quick in CI). A control fully under the dock at rest is fine; one a player has focused must never be, and one Tab never
// reaches fails. A control taller than the room between the top bar and a dock can't land whole: it is reported. And a tap on the
// canvas collar a dock paints around itself lands on the dock, never on the control the collar hides; a dock that draws
// its own bar (a border, or no collar) shows that bar, not the canvas backing.
import { saveEntries, veteranSave } from "../measure/perf-audit.mjs";
import { present, routeDrawn, until } from "./check-waits.mjs";
import { seededReplayCode } from "../lib/replay-fixture.mjs";

// Pages that pin a dock at some size, re-measured after the phone screens (#590): Duel, Fundamentals, Daily and Collection
// pin none at any size checked here (their action is the screen's own row, checked by phone-screens.mjs), so they are
// left out. Play keeps its fixed ready bar; Improve's compare and Case Files pin theirs.
// The Boss preview's page is gone since Bosses V3 went live: its address shows Your ladder, a phone screen.
export const DOCK_PAGES = ["#play", "#cases", "#forge/improve/DDB-ATK-CORE-001", "#play/boss-blitz/cases", "#replay", "#ladder"];
export const DOCK_SIZES = [[360, 800], [390, 844], [412, 915], [844, 390], [820, 1180], [1024, 640], [1280, 800]];
/** A phone, upright or sideways, has a short side of 500px or less: it runs in both themes. */
export const dockThemes = ([width, height]) => Math.min(width, height) <= 500 ? ["light", "dark"] : ["light"];
/** How long a page may take to load (its network goes quiet). */
const DOCK_DRAWN_MS = 10_000;
/** How long a loaded page may still take to draw its dock. */
const DOCK_GRACE_MS = 1_500;
const DOCKS = ".pf-pinned-cta, .friend-start-dock, .play-phone-launch, .forge-gold-actions, .replay-transport, .field-end > .field-actions, .play-ready";
/** A page whose dock appears only once something is picked: the one tap that opens it (a fighter to clock in as). A page whose opener is missing shows no dock, which fails below. #replay's transport shows only in its
 *  viewer, so the check opens a seeded match's replay code there (a fresh archive has nothing to watch). */
const OPEN_DOCK = { "#ladder": ".field-pick-roster > li > button" };
/** How long the opening tap may wait for its control. */
const OPENER_MS = 5000;

/** Runs in the page (the built site's CSP allows page.evaluate, not an added script). Finds the first pinned (sticky or
 *  fixed) dock and the controls near it: the last eight Tab stops in main before it and the first eight after it (a dock
 *  can come first in the page and pin over what follows). Then: "count" them; "prepare" control `at` (mark it, focus
 *  the Tab stop before it in the whole page without scrolling, return its name); or "measure" the marked control once
 *  Tab has focused it. */
function inPage([selector, step, at]) {
  const dock = [...document.querySelectorAll(selector)].find((element) => ["sticky", "fixed"].includes(getComputedStyle(element).position) && element.getBoundingClientRect().height > 0);
  if (!dock) return step === "count" ? { dock: false, controls: 0 } : null;
  // Only what Tab reaches: not tabindex -1, not hidden, and not a radio its group skips (Tab enters at the checked one).
  const tabbable = (control) => control.tabIndex >= 0 && !control.disabled && control.checkVisibility({ visibilityProperty: true }) && control.getBoundingClientRect().height > 0 && !control.closest("[inert], [aria-hidden='true']")
    && !(control.type === "radio" && !control.checked && document.querySelector(`input[type=radio][name="${CSS.escape(control.name)}"]:checked`));
  const stops = [...document.querySelectorAll("input, select, textarea, button, a[href], summary, [tabindex]")].filter(tabbable);
  // The page's own controls: everything in the view stage, as a page such as Boss Blitz draws its panels there without a
  // <main> of its own.
  const near = stops.filter((control) => control.closest(".view-stage") && !dock.contains(control));
  const before = near.filter((control) => control.compareDocumentPosition(dock) & Node.DOCUMENT_POSITION_FOLLOWING);
  const after = near.filter((control) => control.compareDocumentPosition(dock) & Node.DOCUMENT_POSITION_PRECEDING);
  const controls = [...before.slice(-8), ...after.slice(0, 8)];
  if (step === "count") {
    // The scroll padding is only as good as the dock's token: it must cover the dock's real height.
    const token = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--pf-pinned-dock-height")) || 0;
    return { dock: true, controls: controls.length, token, height: Math.round(dock.getBoundingClientRect().height) };
  }
  if (step === "prepare") {
    window.scrollTo(0, 0);
    const target = controls[at];
    target.setAttribute("data-dock-target", "");
    const previous = stops[stops.indexOf(target) - 1];
    if (previous) previous.focus({ preventScroll: true }); else document.activeElement?.blur();
    return (target.getAttribute("aria-label") || target.textContent || target.value || target.tagName).trim().slice(0, 30);
  }
  const target = document.querySelector("[data-dock-target]");
  target.removeAttribute("data-dock-target");
  const landed = document.activeElement;
  if (landed !== target) return { skipped: (landed?.getAttribute("aria-label") || landed?.textContent || landed?.tagName || "nothing").trim().slice(0, 30) };
  const box = target.getBoundingClientRect(), pinned = dock.getBoundingClientRect();
  const header = document.querySelector(".shell-top").getBoundingClientRect().bottom;
  // A dock sticky inside a section scrolls away with it: past that section it is off screen and covers nothing.
  const onScreen = pinned.top >= header && pinned.top < innerHeight;
  return {
    top: Math.round(box.top), bottom: Math.round(box.bottom), header: Math.round(header), dock: Math.round(pinned.top),
    covered: onScreen && box.bottom > pinned.top + 1 && box.top < pinned.bottom - 1, underHeader: box.top < header - 1,
    tooTall: onScreen && box.height > pinned.top - header,
  };
}

/** Runs in the page: a dock's painted collar (a spread-only box-shadow, `0 0 0 8px`) must take a tap, not pass it to the
 *  control it hides. Returns what a tap in the middle of the collar above the dock lands on, or null when nothing is
 *  painted outside the dock's own box (its collar is padding, which takes taps by itself). */
function collarTap(selector) {
  const dock = [...document.querySelectorAll(selector)].find((element) => getComputedStyle(element).position === "sticky" && element.getBoundingClientRect().height > 0);
  const spread = dock && /(?:rgba?\([^)]*\)|\S+)\s+0px 0px 0px (\d+(?:\.\d+)?)px/.exec(getComputedStyle(dock).boxShadow)?.[1];
  if (!Number(spread)) return null;
  const box = dock.getBoundingClientRect();
  const hit = document.elementFromPoint(box.left + box.width / 2, box.top - Number(spread) / 2);
  return { spread: Number(spread), lands: dock.contains(hit) ? "dock" : hit ? `${hit.tagName.toLowerCase()}.${String(hit.className).split(" ")[0]}` : "nothing" };
}

/** Runs in the page: a dock that draws its own bar (a border, or no collar: --pf-pinned-collar 0px) must not wear the
 *  shell's canvas backing, which a background a layered page sets itself loses to. Null for a plain canvas-backed dock. */
function ownBar(selector) {
  const dock = [...document.querySelectorAll(selector)].find((element) => getComputedStyle(element).position === "sticky" && element.getBoundingClientRect().height > 0);
  const drawsItsOwn = dock && (parseFloat(getComputedStyle(dock).borderTopWidth) > 0 || parseFloat(getComputedStyle(dock).getPropertyValue("--pf-pinned-collar")) === 0);
  if (!drawsItsOwn) return null;
  const probe = document.body.appendChild(document.createElement("div"));
  probe.style.background = "var(--pf-canvas)";
  const canvas = getComputedStyle(probe).backgroundColor;
  probe.remove();
  const style = getComputedStyle(dock);
  return { canvas: style.backgroundColor === canvas, collarShadow: /0px 0px 0px [\d.]+px/.test(style.boxShadow), background: style.backgroundColor, shadow: style.boxShadow };
}

/** Taps the first match of `selector` if the page shows one. A size where it is missing has no dock to open: that is
 *  not a failure here, and a page that never shows a dock at any size fails in checkPinnedDocks. */
function tapIfShown(page, selector) {
  return page.locator(selector).first().click({ timeout: OPENER_MS }).then(() => true, () => false);
}

/** One page at one size: opens its dock if a tap does, checks the dock's collar and bar, then Tabs onto each control
 *  near it. Returns whether a pinned dock showed. */
async function checkPage(page, base, [hash, route], where, result, failures) {
  await page.goto(base + route);
  await page.waitForSelector(".shell-top");
  if (!(await routeDrawn(page))) failures.push(`${where}: the page never drew its route`);
  if (OPEN_DOCK[hash]) await tapIfShown(page, OPEN_DOCK[hash]);
  // Each page draws its dock once its lazy chunks have loaded, which can take a while on a busy CPU. Wait for the network
  // to go quiet, then a short while for the dock: at a size where the page pins none, it never comes, and waiting the
  // whole limit there was most of this phase's time.
  await page.waitForLoadState("networkidle", { timeout: DOCK_DRAWN_MS }).then(() => true, () => false);
  await until(page, present(page, DOCKS), DOCK_GRACE_MS);
  await page.waitForTimeout(600);
  const collar = await page.evaluate(collarTap, DOCKS);
  if (collar && collar.lands !== "dock") failures.push(`${where}: a tap on the pinned dock's painted ${collar.spread}px collar lands on ${collar.lands} behind it`);
  const bar = await page.evaluate(ownBar, DOCKS);
  if (bar && (bar.canvas || bar.collarShadow)) failures.push(`${where}: a pinned dock that draws its own bar shows the canvas backing instead (${bar.background}; ${bar.shadow})`);
  const { dock, controls, token, height } = await page.evaluate(inPage, [DOCKS, "count"]);
  if (dock && token < height - 1) failures.push(`${where}: the pinned dock is ${height}px tall but --pf-pinned-dock-height is ${token}px, so focus can land under it`);
  // Focus the Tab stop before each control without scrolling, then Tab onto it, so the browser scrolls it into view.
  for (let index = 0; index < controls; index += 1) {
    const label = await page.evaluate(inPage, [DOCKS, "prepare", index]);
    await page.keyboard.press("Tab");
    // Reduced motion: Tab's scroll lands at once; two frames let the layout catch up.
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    const fit = await page.evaluate(inPage, [DOCKS, "measure"]);
    if (fit.skipped) { failures.push(`${where}: Tab did not reach "${label}" (it landed on "${fit.skipped}")`); continue; }
    result.checked += 1;
    result.checkedOn.set(hash, (result.checkedOn.get(hash) ?? 0) + 1);
    if (fit.tooTall) result.tooTall.push(`${where} "${label}"`);
    else if (fit.covered || fit.underHeader) failures.push(`${where}: focused "${label}" is not clear of the pinned dock (${JSON.stringify(fit)})`);
  }
  return dock;
}

export async function checkPinnedDocks(browser, base, failures) {
  const save = veteranSave();
  // `checkedOn`: by page as well as in all, so a page that shows its dock but checks no control near it fails.
  const result = { checked: 0, tooTall: [], checkedOn: new Map() };
  const docked = new Set();
  const replayCode = await seededReplayCode();
  const routes = DOCK_PAGES.map((hash) => [hash, hash === "#replay" ? `#replay/${replayCode}` : hash]);
  for (const [width, height] of DOCK_SIZES) for (const theme of dockThemes([width, height])) {
    const context = await browser.newContext({ viewport: { width, height }, colorScheme: theme, isMobile: true, hasTouch: true, reducedMotion: "reduce", serviceWorkers: "block" });
    await context.addInitScript((entries) => { for (const { key, value } of entries) if (!localStorage.getItem(key)) localStorage.setItem(key, value); }, saveEntries(save));
    const page = await context.newPage();
    for (const route of routes) if (await checkPage(page, base, route, `${width}x${height} ${theme} ${route[0]}`, result, failures)) docked.add(route[0]);
    await context.close();
  }
  if (!result.checked) failures.push("pinned docks: no control near a pinned dock was found to check");
  for (const hash of DOCK_PAGES) if (!docked.has(hash)) failures.push(`pinned docks: ${hash} showed no pinned dock at any size, so nothing on it was checked`);
    else if (!result.checkedOn.get(hash)) failures.push(`pinned docks: ${hash} showed a pinned dock but no control near it was checked at any size`);
  return result;
}
