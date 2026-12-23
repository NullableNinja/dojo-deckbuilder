// The reel's payoff beat moves nothing (docs/decisions/gold-stars/reel-payoff.md), run by scripts/check/shell-check.mjs.
// The strip is laid out from the reel's finish beat and shown when its stamp lands, after the K.O. hold: from the moment
// "See the report" appears to the strip's end, the stage, the finish button and the reel itself stay where they were.
// On the Corporate Ladder's stop reel, at 390 and 1440 in light and dark, with a career two Merit short of a Gold Star
// level (scripts/probes/near-star-save.mjs) so the strip has all three lines; the reel runs at 4x to its finish.
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { saveEntries } from "../measure/perf-audit.mjs";
import { notesFiledAsRead } from "../probes/shots.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../..");
const SIZES = [[390, 844], [1440, 900]];
/** How far (px) anything may move between the finish beat and the payoff's end. */
const STILL = 1;
const nearStarSave = () => JSON.parse(execFileSync(process.execPath, ["--experimental-strip-types", "--no-warnings", join(ROOT, "scripts/probes/near-star-save.mjs")], { cwd: ROOT, encoding: "utf8" }));

/** Where the reel, its stage and its finish button stand, and the strip's state. */
const geometry = (page) => page.evaluate(() => {
  const box = (selector) => { const rect = document.querySelector(selector)?.getBoundingClientRect(); return rect ? [rect.top, rect.bottom, rect.left, rect.right].map(Math.round) : null; };
  const strip = document.querySelector(".reel-payoff");
  return { reel: box(".bout-reel"), stage: box(".bout-reel__stage"), finish: box(".bout-reel__finish"), strip: box(".reel-payoff"), waiting: strip?.hasAttribute("data-waiting") ?? null, phase: strip?.getAttribute("data-phase") ?? null };
});

const moved = (before, after) => ["reel", "stage", "finish"].filter((part) => !before[part] || !after[part] || before[part].some((edge, index) => Math.abs(edge - after[part][index]) > STILL));

async function checkOne(browser, base, { width, height, theme, save }, failures) {
  const label = `${width} ${theme} Ladder reel payoff`;
  const context = await browser.newContext({ viewport: { width, height }, colorScheme: theme, isMobile: width < 600, hasTouch: width < 600, serviceWorkers: "block" });
  await context.addInitScript((entries) => { for (const { key, value } of entries) localStorage.setItem(key, value); }, [...saveEntries(save), ...notesFiledAsRead()]);
  const page = await context.newPage();
  try {
    await page.goto(`${base}#ladder`);
    for (const name of ["Clock in as Auntie Parry", "Got it", "Auto-battle"]) {
      const button = page.getByRole("button", { name }).first();
      await button.waitFor({ timeout: 15_000 });
      await button.click();
    }
    await page.getByRole("radio", { name: "4×" }).click();
    // The finish beat: the button is there and the strip is laid out, waiting for the stamp. A Finish it offer on the way
    // (app/ladder/ladder-finish-it.tsx) is let play.
    const letItPlay = page.getByRole("button", { name: "Let it play" });
    for (let waited = 0; !(await page.locator(".bout-reel__finish").count()); waited += 250) {
      if (waited > 60_000) throw new Error("the reel never reached its finish");
      if (await letItPlay.count()) await letItPlay.click();
      await page.waitForTimeout(250);
    }
    const atFinish = await geometry(page);
    if (!atFinish.strip) failures.push(`${label}: no payoff strip laid out at the finish beat`);
    else if (!atFinish.waiting) failures.push(`${label}: the strip showed before the stamp (it should wait, laid out, through the K.O. hold)`);
    await page.waitForFunction(() => document.querySelector(".reel-payoff")?.getAttribute("data-phase") === "done", null, { timeout: 5000 });
    const done = await geometry(page);
    const shifted = moved(atFinish, done);
    if (shifted.length) failures.push(`${label}: ${shifted.join(", ")} moved when the payoff played (${JSON.stringify({ atFinish, done })})`);
  } catch (error) {
    failures.push(`${label}: ${String(error).split("\n")[0]}`);
  } finally {
    await context.close();
  }
}

/** Runs the check at each size and theme; returns how many reels were checked. */
export async function checkReelPayoffStill(browser, base, failures) {
  const save = nearStarSave();
  let reels = 0;
  for (const [width, height] of SIZES) for (const theme of ["light", "dark"]) {
    await checkOne(browser, base, { width, height, theme, save }, failures);
    reels += 1;
  }
  return reels;
}
