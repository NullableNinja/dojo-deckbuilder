// Pinned docks never hide a focused control (A11Y-K1), run by scripts/check/shell-check.mjs. On every page with a dock
// pinned above the thumb bar, Tab walks through the controls that come before the dock, as a keyboard player would, and
// each one must land whole between the top bar and the dock: the shell's scroll padding grows by the dock's
// --pf-pinned-dock-height (app/shell/shell.css). Phones upright at 360, 390 and 412 and one held sideways (844x390, a
// real viewport: never a full-page shot, which is not sideways), in light and dark, with a Level 30 save so every
// page is open. A control fully under the dock at rest is fine; one a player has focused must never be. And a tap on the
// canvas collar a dock paints around itself lands on the dock, never on the control the collar hides; a dock that draws
// its own bar (a border, or no collar) shows that bar, not the canvas backing.
import { saveEntries, veteranSave } from "../measure/perf-audit.mjs";
import { present, routeDrawn, until } from "./check-waits.mjs";

// Pages that still pin a dock on a phone: Duel, Fundamentals, Daily, Play and Collection are phone screens now, their
// action in the screen's own row (checked by phone-screens.mjs). Improve a card's Original | Improved compare pins its
// actions at every size; the Boss preview pins Fight upright, and Case Files pins it on a phone held sideways.
export const DOCK_PAGES = ["#forge/improve/DDB-ATK-CORE-001", "#play/boss-blitz/preview", "#play/boss-blitz/cases"];
export const DOCK_SIZES = [[360, 800], [390, 844], [412, 915], [844, 390]];
/** How long a page may take to draw its pinned dock. */
const DOCK_DRAWN_MS = 10_000;
const DOCKS = ".pf-pinned-cta, .friend-start-dock, .play-phone-launch, .forge-gold-actions, .replay-transport";

/** Runs in the page (the built site's CSP allows page.evaluate, not an added script). Finds the first pinned (sticky) dock
 *  and the visible controls before it in document order, then: "count" them; "prepare" control `at` (mark it, focus the
 *  one before it without scrolling, return its name); or "measure" the marked control once Tab has focused it. */
function inPage([selector, step, at]) {
  const dock = [...document.querySelectorAll(selector)].find((element) => getComputedStyle(element).position === "sticky" && element.getBoundingClientRect().height > 0);
  // The page's own controls: everything in the view stage, as a page such as Boss Blitz draws its panels there without a
  // <main> of its own.
  const tabbable = (control) => control.getBoundingClientRect().height > 0 && !control.disabled && control.tabIndex >= 0;
  const controls = !dock ? [] : [...document.querySelectorAll(".view-stage :is(input, select, textarea, button, a[href], [tabindex='0'])")]
    .filter((control) => !dock.contains(control) && control.compareDocumentPosition(dock) & Node.DOCUMENT_POSITION_FOLLOWING && tabbable(control));
  if (step === "count") return controls.length;
  if (step === "prepare") {
    window.scrollTo(0, 0);
    const target = controls[at];
    target.setAttribute("data-dock-target", "");
    // The control Tab leaves from: the one before it on the page, or for the first, the last shell control before it.
    const everything = [...document.querySelectorAll("input, select, textarea, button, a[href], [tabindex='0']")].filter(tabbable);
    (controls[at - 1] ?? everything[everything.indexOf(target) - 1])?.focus({ preventScroll: true });
    return (target.getAttribute("aria-label") || target.textContent || target.value || target.tagName).trim().slice(0, 30);
  }
  const target = document.querySelector("[data-dock-target]");
  target.removeAttribute("data-dock-target");
  if (document.activeElement !== target) return { skipped: true };
  const box = target.getBoundingClientRect();
  return { top: Math.round(box.top), bottom: Math.round(box.bottom), header: Math.round(document.querySelector(".shell-top").getBoundingClientRect().bottom), dock: Math.round(dock.getBoundingClientRect().top) };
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

export async function checkPinnedDocks(browser, base, failures) {
  const save = veteranSave();
  let checked = 0;
  // By page as well as in all: one page that loses its dock would otherwise pass while the others check controls.
  const checkedOn = new Map(DOCK_PAGES.map((hash) => [hash, 0]));
  for (const [width, height] of DOCK_SIZES) for (const theme of ["light", "dark"]) {
    const context = await browser.newContext({ viewport: { width, height }, colorScheme: theme, isMobile: true, hasTouch: true, reducedMotion: "reduce", serviceWorkers: "block" });
    await context.addInitScript((entries) => { for (const { key, value } of entries) if (!localStorage.getItem(key)) localStorage.setItem(key, value); }, saveEntries(save));
    const page = await context.newPage();
    for (const hash of DOCK_PAGES) {
      await page.goto(base + hash);
      await page.waitForSelector(".shell-top");
      if (!(await routeDrawn(page))) failures.push(`${width}x${height} ${theme} ${hash}: the page never drew its route`);
      // Each page draws its dock once it has loaded, which can take a while on a busy CPU; a page that never
      // draws one checks no controls, and "no control before a pinned dock" below fails if none of them does.
      await until(page, present(page, DOCKS), DOCK_DRAWN_MS);
      await page.waitForTimeout(600);
      const collar = await page.evaluate(collarTap, DOCKS);
      if (collar && collar.lands !== "dock") failures.push(`${width}x${height} ${theme} ${hash}: a tap on the pinned dock's painted ${collar.spread}px collar lands on ${collar.lands} behind it`);
      const bar = await page.evaluate(ownBar, DOCKS);
      if (bar && (bar.canvas || bar.collarShadow)) failures.push(`${width}x${height} ${theme} ${hash}: a pinned dock that draws its own bar shows the canvas backing instead (${bar.background}; ${bar.shadow})`);
      const count = await page.evaluate(inPage, [DOCKS, "count"]);
      // The last eight controls before the dock: the ones a pinned dock can hide. Focus the control before each without
      // scrolling, then Tab onto it, so the browser scrolls it into view itself.
      for (let index = Math.max(0, count - 8); index < count; index += 1) {
        const label = await page.evaluate(inPage, [DOCKS, "prepare", index]);
        await page.keyboard.press("Tab");
        await page.waitForTimeout(120);
        const fit = await page.evaluate(inPage, [DOCKS, "measure"]);
        if (fit.skipped) continue;
        checked += 1;
        checkedOn.set(hash, checkedOn.get(hash) + 1);
        if (fit.bottom > fit.dock + 1 || fit.top < fit.header - 1) failures.push(`${width}x${height} ${theme} ${hash}: focused "${label}" is not clear of the pinned dock (${JSON.stringify(fit)})`);
      }
    }
    await context.close();
  }
  if (!checked) failures.push("pinned docks: no control before a pinned dock was found to check");
  for (const [hash, count] of checkedOn) if (!count) failures.push(`pinned docks: ${hash} showed no control before a pinned dock at any size`);
  return checked;
}
