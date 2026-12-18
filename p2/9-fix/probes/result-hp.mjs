// PR 293 fix probe: the result screen's HP bar at tablet and desktop, light and dark. A launch at 28 HP against a 1 HP
// opponent is finished by Auto (seeded, so main and the branch play the same bout); then the bar is shown in each
// tier by giving it the class and width match-result.tsx renders for that HP (main ignores the tier class).
import { mkdirSync, writeFileSync } from "node:fs";
import { browser, openMat, SIZES, launchAt } from "./hud-lib.mjs";
const BASE = process.env.BASE, OUT = process.env.OUT;
mkdirSync(OUT, { recursive: true });
const TIERS = { healthy: 26, warning: 15, critical: 6 };
const report = [];

async function finishByAuto(page) {
  await page.getByRole("button", { name: /^Auto/i }).first().click();
  await page.waitForTimeout(800);
  for (let k = 0; k < 3; k++) { const go = page.getByRole("button", { name: /^(Start Auto|Hand it to Auto|Go|Auto battle)/i }); if (await go.count()) { await go.first().click(); await page.waitForTimeout(600); } }
  for (let i = 0; i < 240; i++) {
    if (await page.locator(".mr-hp-bar").count()) return;
    const skip = page.getByRole("button", { name: /^(Got it|Skip|Continue|See the result|Fast forward)/i }); if (await skip.count()) await skip.first().click().catch(() => {});
    await page.waitForTimeout(1000);
  }
  throw new Error("no result screen");
}

const b = await browser();
for (const size of Object.values(SIZES)) for (const theme of ["light", "dark"]) {
  const { page, context } = await openMat(b, BASE, { size, theme, launch: launchAt(28, 1) });
  await finishByAuto(page);
  await page.waitForTimeout(2500);
  const real = await page.evaluate(() => { const bar = document.querySelector(".mr-hp-bar"); return { className: bar.className, hp: bar.previousElementSibling.textContent }; });
  for (const [tier, hp] of Object.entries(TIERS)) {
    const colours = await page.evaluate(({ tier, hp }) => {
      const bar = document.querySelector(".mr-hp-bar");
      bar.className = `mr-hp-bar hp-tier-${tier}`;
      bar.querySelector("i").style.width = `${hp / 30 * 100}%`;
      bar.previousElementSibling.firstChild.textContent = String(hp);
      return { fill: getComputedStyle(bar.querySelector("i")).backgroundColor, track: getComputedStyle(bar).backgroundColor, page: getComputedStyle(bar.closest(".mr-hp").parentElement).backgroundColor };
    }, { tier, hp });
    report.push({ tier, size: size.name, theme, real, ...colours });
    await page.waitForTimeout(200);
    const name = `result-${tier}-${size.name}-${theme}`;
    await page.screenshot({ path: `${OUT}/${name}.png`, animations: "disabled", caret: "hide" });
    const box = await page.locator(".mr-hp").boundingBox();
    await page.screenshot({ path: `${OUT}/crop-${name}.png`, animations: "disabled", caret: "hide", clip: { x: Math.max(0, box.x - 16), y: Math.max(0, box.y - 16), width: box.width + 32, height: box.height + 32 } });
  }
  await context.close();
}
writeFileSync(`${OUT}/result-colours.json`, JSON.stringify(report, null, 1));
await b.close();
console.log("done", report.length);
