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

/** Opens the Desk from the tab and closes it with Escape at each size and theme; returns how many round trips it checked. */
export async function checkMatchDesk(browser, base, failures) {
  let checked = 0;
  for (const [width, height, touch] of DESK_SIZES) for (const theme of THEMES) {
    const where = `${width}x${height} ${theme} match DESK tab`;
    const context = await browser.newContext({ viewport: { width, height }, colorScheme: theme, hasTouch: touch, reducedMotion: "reduce", serviceWorkers: "block" });
    await context.addInitScript((entries) => { for (const { key, value } of entries) if (!localStorage.getItem(key)) localStorage.setItem(key, value); }, saveEntries(veteranSave()));
    const page = await context.newPage();
    await startDuel(page, base);
    // An opening scene can still be up after the intros; it holds the shell and keeps the tab aside, so wait it out.
    const tabLive = async () => { await skipIntro(page, 300); return (await page.evaluate(readFocus)).tabLive; };
    if (!(await until(page, tabLive, TAB_LIVE_MS))) { failures.push(`${where}: the tab never came back from the opening scenes`); await context.close(); continue; }
    const tab = page.locator(".shell-match-tab");
    if (!(await tab.count())) { failures.push(`${where}: no tab on the live mat`); await context.close(); continue; }
    await tab.focus();
    await page.keyboard.press("Enter");
    await page.waitForTimeout(600);
    if (await tab.getAttribute("aria-expanded") !== "true") failures.push(`${where}: Enter on the tab did not open the Desk`);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(600);
    const after = await page.evaluate(readFocus);
    if (!after.focus.includes("shell-match-tab")) failures.push(`${where}: after Escape focus is on "${after.focus}", not the tab`);
    if (!after.tabLive) failures.push(`${where}: after Escape the tab is still inert`);
    checked += 1;
    await context.close();
  }
  return checked;
}
