// The bout reel's finish row is always in view (the UX desk, Dec 22): when a reel ends, its row (Carry on, See the
// report) sits fully inside the viewport at every house size and 1180x820, in light and dark, and the button focus lands
// on can be seen. Run by scripts/check/shell-check.mjs on a Story chapter on Auto with Ringside watched (the owner's
// path), skipped to its end; or alone against a running preview: `node scripts/check/reel-finish-check.mjs --base URL`.
import { saveEntries, veteranSave } from "../measure/perf-audit.mjs";
import { SEEDED_RANDOM } from "../probes/shots.mjs";
import { PREFS, storySave } from "./reel-watch.mjs";

export const REEL_FINISH_SIZES = [
  { name: "360x800", width: 360, height: 800, touch: true },
  { name: "390x844", width: 390, height: 844, touch: true },
  { name: "412x915", width: 412, height: 915, touch: true },
  { name: "844x390", width: 844, height: 390, touch: true },
  { name: "820x1180", width: 820, height: 1180, touch: true },
  { name: "1180x820", width: 1180, height: 820, touch: true },
  { name: "1440x900", width: 1440, height: 900, touch: false },
];

/** In the page: wait for the reel's finish button, then measure its row and the focused control against the viewport. */
function measureFinish() {
  return new Promise((resolve) => {
    const read = () => {
      const reel = document.querySelector("dialog.bout-reel[open]");
      const finish = reel?.querySelector(".bout-reel__finish");
      if (!finish) { requestAnimationFrame(read); return; }
      requestAnimationFrame(() => {
        const box = (element) => { const rect = element.getBoundingClientRect(); return { top: Math.round(rect.top), bottom: Math.round(rect.bottom) }; };
        const focused = document.activeElement;
        resolve({ row: box(finish.closest(".bout-reel__controls")), buttons: [...finish.parentElement.querySelectorAll("button")].map(box), focus: focused && reel.contains(focused) ? { name: focused.textContent.trim(), ...box(focused) } : null, height: innerHeight });
      });
    };
    read();
  });
}

const inView = (box, height) => box.top >= 0 && box.bottom <= height;

export async function checkReelFinish(browser, base, failures) {
  const entries = [...saveEntries(veteranSave()), storySave(), PREFS, { key: "paper-fu:paper-fu-reprints-seen-v1", value: JSON.stringify({ seen: true }) }];
  const measured = [];
  for (const size of REEL_FINISH_SIZES) for (const theme of ["light", "dark"]) {
    const where = `${size.name} ${theme}`;
    const context = await browser.newContext({ viewport: { width: size.width, height: size.height }, isMobile: size.touch, hasTouch: size.touch, colorScheme: theme, reducedMotion: "reduce", serviceWorkers: "block" });
    try {
      await context.addInitScript(SEEDED_RANDOM, 20261218);
      await context.addInitScript((list) => { if (sessionStorage.getItem("reel-finish")) return; sessionStorage.setItem("reel-finish", "1"); for (const { key, value } of list) localStorage.setItem(key, value); }, entries);
      const page = await context.newPage();
      page.on("pageerror", (error) => failures.push(`${where}: page error ${error.message}`));
      await page.goto(`${base}#campaigns/story/board`);
      await page.waitForSelector("dialog.bout-reel[open] .bout-reel__skip", { timeout: 30000 });
      await page.keyboard.press("Shift");
      const result = page.evaluate(measureFinish);
      await page.locator("dialog.bout-reel[open] .bout-reel__skip").click();
      const seen = await result;
      measured.push({ where, ...seen });
      if (!inView(seen.row, seen.height)) failures.push(`${where}: the reel's finish row is at ${seen.row.top}-${seen.row.bottom} on a ${seen.height}px screen`);
      for (const button of seen.buttons) if (!inView(button, seen.height)) failures.push(`${where}: a finish button is at ${button.top}-${button.bottom} on a ${seen.height}px screen`);
      if (seen.focus && !inView(seen.focus, seen.height)) failures.push(`${where}: focus landed on "${seen.focus.name}" at ${seen.focus.top}-${seen.focus.bottom}, off a ${seen.height}px screen`);
    } catch (error) {
      failures.push(`${where}: ${String(error.message ?? error).split("\n")[0]}`);
    } finally {
      await context.close();
    }
  }
  return measured;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { createRequire } = await import("node:module");
  const { chromium } = createRequire(import.meta.url)("playwright");
  const base = process.argv[process.argv.indexOf("--base") + 1];
  if (!process.argv.includes("--base") || !base) throw new Error("usage: node scripts/check/reel-finish-check.mjs --base http://localhost:4173/<site path>/");
  const browser = await chromium.launch();
  const failures = [];
  const measured = await checkReelFinish(browser, base, failures);
  for (const row of measured) console.log(`${row.where.padEnd(16)} row ${row.row.top}-${row.row.bottom} of ${row.height}${row.focus ? `, focus "${row.focus.name}" ${row.focus.top}-${row.focus.bottom}` : ""}`);
  await browser.close();
  console.log(failures.length ? `\n${failures.join("\n")}` : "\nThe finish row and its focus are in view at every size.");
  process.exitCode = failures.length ? 1 : 0;
}
