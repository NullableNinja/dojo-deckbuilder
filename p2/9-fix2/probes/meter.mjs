// The Quarterly Review meter on main and the branch: its box, and the computed fill and track colours in both themes.
import { shotContext } from "/tmp/claude-0/s/323206770752/scratchpad/wt-293b/scripts/probes/shots.mjs";
import { veteranSave } from "/tmp/claude-0/s/323206770752/scratchpad/wt-293b/scripts/measure/perf-audit.mjs";
import { browser } from "./hud-lib.mjs";
const b = await browser();
for (const theme of ["light", "dark"]) {
  const context = await shotContext(b, { size: { width: 390, height: 844, phone: true }, theme, saved: veteranSave(), opts: { scale: 1, seed: 20261218, date: "2026-12-14T15:00:00Z" } });
  const page = await context.newPage();
  await page.goto(process.env.BASE + "#today/review");
  await page.waitForSelector(".qr-next-reward progress", { timeout: 30000 });
  console.log(theme, JSON.stringify(await page.evaluate(() => { const p = document.querySelector(".qr-next-reward progress"); const cs = getComputedStyle(p); return { border: cs.borderTopColor, card: getComputedStyle(p.closest(".qr-scorecard")).backgroundColor, h: p.getBoundingClientRect().height, font: cs.fontSize, boxSizing: cs.boxSizing, value: p.value, max: p.max, track: getComputedStyle(p, "::-webkit-progress-bar").backgroundColor, fill: getComputedStyle(p, "::-webkit-progress-value").backgroundColor, bg: cs.backgroundColor, color: cs.color }; })));
  await context.close();
}
await b.close();
