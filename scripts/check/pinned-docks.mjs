// Pinned docks never hide a focused control (A11Y-K1), run by scripts/check/shell-check.mjs. On every page with a dock
// pinned above the thumb bar, Tab walks through the controls that come before the dock, as a keyboard player would, and
// each one must land whole between the top bar and the dock: the shell's scroll padding grows by the dock's
// --pf-pinned-dock-height (app/shell/shell.css). Phones upright at 360, 390 and 412, one held sideways (844x390, a
// real viewport: never a full-page shot, which is not sideways), a tablet and two wider screens where docks still pin
// (Case Files to 860px, Play's fixed ready bar), in light and dark, with a Level 30 save so every page is open. A
// control fully under the dock at rest is fine; one a player has focused must never be, and one Tab never reaches fails.
import { saveEntries, veteranSave } from "../measure/perf-audit.mjs";

export const DOCK_PAGES = ["#duel", "#fundamentals", "#daily", "#play", "#collection", "#cases", "#forge/improve", "#replay", "#ladder"];
export const DOCK_SIZES = [[360, 800], [390, 844], [412, 915], [844, 390], [820, 1180], [1024, 640], [1280, 800]];
const DOCKS = ".pf-pinned-cta, .friend-start-dock, .play-phone-launch, .forge-gold-actions, .replay-transport, .field-end > .field-actions, .play-ready";
/** A page whose dock appears only once something is picked: the one tap that opens it (a card to improve, a replay to
 *  watch, a fighter to clock in as). */
const OPEN_DOCK = { "#forge/improve": "main .workshop-section button:not(.button)", "#replay": "role=button[name=\"Watch\"]", "#ladder": ".field-pick-roster > li > button" };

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
  const near = stops.filter((control) => control.closest("main") && !dock.contains(control));
  const before = near.filter((control) => control.compareDocumentPosition(dock) & Node.DOCUMENT_POSITION_FOLLOWING);
  const after = near.filter((control) => control.compareDocumentPosition(dock) & Node.DOCUMENT_POSITION_PRECEDING);
  const controls = [...before.slice(-8), ...after.slice(0, 8)];
  if (step === "count") return { dock: true, controls: controls.length };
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
  return {
    top: Math.round(box.top), bottom: Math.round(box.bottom), header: Math.round(header), dock: Math.round(pinned.top),
    covered: box.bottom > pinned.top + 1 && box.top < pinned.bottom - 1, underHeader: box.top < header - 1,
    // Taller than the room between the top bar and the dock: it can't land whole, so it is reported, not failed.
    tooTall: box.height > pinned.top - header,
  };
}

export async function checkPinnedDocks(browser, base, failures) {
  const save = veteranSave();
  let checked = 0;
  const docked = new Set();
  const tooTall = [];
  for (const [width, height] of DOCK_SIZES) for (const theme of ["light", "dark"]) {
    const context = await browser.newContext({ viewport: { width, height }, colorScheme: theme, isMobile: true, hasTouch: true, reducedMotion: "reduce", serviceWorkers: "block" });
    await context.addInitScript((entries) => { for (const { key, value } of entries) if (!localStorage.getItem(key)) localStorage.setItem(key, value); }, saveEntries(save));
    const page = await context.newPage();
    for (const hash of DOCK_PAGES) {
      await page.goto(base + hash);
      await page.waitForSelector(".shell-top");
      if (OPEN_DOCK[hash]) await page.locator(OPEN_DOCK[hash]).first().click({ timeout: 5000 }).catch(() => {});
      // Pages load lazily: wait for a pinned dock (some sizes have none), then for the page to settle.
      await page.waitForFunction((selector) => [...document.querySelectorAll(selector)].some((element) => ["sticky", "fixed"].includes(getComputedStyle(element).position) && element.getBoundingClientRect().height > 0), DOCKS, { timeout: 3000 }).catch(() => {});
      await page.waitForTimeout(600);
      const { dock, controls: count } = await page.evaluate(inPage, [DOCKS, "count"]);
      if (dock) docked.add(hash);
      // The controls a pinned dock can hide. Focus the Tab stop before each without scrolling, then Tab onto it, so the
      // browser scrolls it into view itself.
      for (let index = 0; index < count; index += 1) {
        const label = await page.evaluate(inPage, [DOCKS, "prepare", index]);
        await page.keyboard.press("Tab");
        await page.waitForTimeout(200);
        const fit = await page.evaluate(inPage, [DOCKS, "measure"]);
        if (fit.skipped) { failures.push(`${width}x${height} ${theme} ${hash}: Tab did not reach "${label}" (it landed on "${fit.skipped}")`); continue; }
        checked += 1;
        if (fit.tooTall) tooTall.push(`${width}x${height} ${theme} ${hash} "${label}"`);
        else if (fit.covered || fit.underHeader) failures.push(`${width}x${height} ${theme} ${hash}: focused "${label}" is not clear of the pinned dock (${JSON.stringify(fit)})`);
      }
    }
    await context.close();
  }
  if (!checked) failures.push("pinned docks: no control before a pinned dock was found to check");
  for (const hash of DOCK_PAGES) if (!docked.has(hash)) failures.push(`pinned docks: ${hash} showed no pinned dock at any size, so nothing on it was checked`);
  return { checked, tooTall };
}
