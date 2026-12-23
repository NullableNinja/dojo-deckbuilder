// The live match's DESK pull-tab keeps focus round the Desk (app/shell/shell-top.tsx), run by scripts/check/shell-check.mjs.
// The tab steps aside and goes inert under the mat's own dialogs, keyed on the shell's overlay signal, which outlives the
// Desk's close by a frame; the review of #549 found that tail making the tab inert just as the closing Desk handed focus
// back, so focus fell to the page. On a seeded duel at both tablets (touch) and the desktop, in light and dark: the tab
// opens the Desk, Escape closes it, and focus is back on the tab, which is live.
import { saveEntries, veteranSave } from "../measure/perf-audit.mjs";
import { skipIntro, startDuel } from "./mat-stand.mjs";
import { until } from "./check-waits.mjs";

const DESK_SIZES = [[820, 1180, true], [1180, 820, true], [1440, 900, false]];
const THEMES = ["light", "dark"];
/** How long the opening scenes may hold the shell before the check gives up on a duel (ms). */
const TAB_LIVE_MS = 15_000;

/** Where focus is, by class (or tag), and whether the tab is live. */
const readFocus = () => {
  const active = document.activeElement;
  const tab = document.querySelector(".shell-match-tab");
  return { focus: active === document.body ? "body" : (active?.className?.toString() || active?.tagName || "none"), tabLive: Boolean(tab && !tab.closest("[inert]")) };
};

/** What holds the shell when the tab stays aside: open dialogs and aria-modal elements, by class. */
const readHolders = () => [...document.querySelectorAll("dialog[open], [aria-modal='true']")].map((element) => element.className?.toString().slice(0, 40) || element.tagName).join(", ") || "no dialog (an overlay hold)";

/** The duel's own moments that take the shell (and focus) whenever they come: a scene reveal or a decision. */
const INTERRUPTIONS = ".qd-choice__sheet, button.scene-reveal-dismiss, button.face-off-go";
const ROUND_TRIPS = 3;

/** Starts the seeded duel and waits until nothing holds the shell, answering decisions (first option) on the way. */
async function duelAtRest(page, base) {
  await startDuel(page, base);
  const answer = () => page.locator(".qd-choice__sheet button").filter({ visible: true }).first().click({ timeout: 300 }).then(() => true, () => false);
  return until(page, async () => { await skipIntro(page, 300); await answer(); return (await page.evaluate(readFocus)).tabLive; }, TAB_LIVE_MS);
}

/** Opens the Desk from the tab and closes it with Escape; `interrupted` when the duel took the shell in between. */
async function deskRoundTrip(page) {
  const tab = page.locator(".shell-match-tab");
  await tab.focus();
  await page.keyboard.press("Enter");
  await page.waitForTimeout(600);
  const opened = await tab.getAttribute("aria-expanded") === "true";
  await page.keyboard.press("Escape");
  await page.waitForTimeout(600);
  const interrupted = await page.locator(INTERRUPTIONS).filter({ visible: true }).count() > 0;
  return { opened, interrupted, ...(await page.evaluate(readFocus)) };
}

/** Opens the Desk from the tab and closes it with Escape at each size and theme; returns how many round trips it checked. */
export async function checkMatchDesk(browser, base, failures) {
  let checked = 0;
  for (const [width, height, touch] of DESK_SIZES) for (const theme of THEMES) {
    const where = `${width}x${height} ${theme} match DESK tab`;
    const context = await browser.newContext({ viewport: { width, height }, colorScheme: theme, hasTouch: touch, reducedMotion: "reduce", serviceWorkers: "block" });
    await context.addInitScript((entries) => { for (const { key, value } of entries) if (!localStorage.getItem(key)) localStorage.setItem(key, value); }, saveEntries(veteranSave()));
    const page = await context.newPage();
    let trip = null;
    for (let attempt = 0; attempt < ROUND_TRIPS && (!trip || trip.interrupted); attempt += 1) {
      if (attempt === 0 ? !(await duelAtRest(page, base)) : !(await until(page, async () => (await page.evaluate(readFocus)).tabLive, TAB_LIVE_MS))) break;
      trip = await deskRoundTrip(page);
    }
    if (!trip) failures.push(`${where}: the tab never came back from the opening scenes (held by ${await page.evaluate(readHolders)})`);
    else if (trip.interrupted) failures.push(`${where}: the duel interrupted all ${ROUND_TRIPS} round trips`);
    else {
      if (!trip.opened) failures.push(`${where}: Enter on the tab did not open the Desk`);
      if (!trip.focus.includes("shell-match-tab")) failures.push(`${where}: after Escape focus is on "${trip.focus}", not the tab`);
      if (!trip.tabLive) failures.push(`${where}: after Escape the tab is still inert`);
      checked += 1;
    }
    await context.close();
  }
  return checked;
}
