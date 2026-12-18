// The Quarterly Review meter's drawn fill and track, sampled from the rendered pixels (by sample.py) (the progress parts have no
// computed colour of their own): the meter is set half full, captured, and the middle of each half is read.
import { shotContext } from "/tmp/claude-0/s/323206770752/scratchpad/wt-p2-state-tokens/scripts/probes/shots.mjs";
import { veteranSave } from "/tmp/claude-0/s/323206770752/scratchpad/wt-p2-state-tokens/scripts/measure/perf-audit.mjs";
import { browser } from "./hud-lib.mjs";
const b = await browser();
for (const theme of ["light", "dark"]) {
  const context = await shotContext(b, { size: { width: 390, height: 844, phone: true }, theme, saved: veteranSave(), opts: { scale: 1, seed: 20261218, date: "2026-12-14T15:00:00Z" } });
  const page = await context.newPage();
  await page.goto(process.env.BASE + "#today/review");
  const meter = page.locator(".qr-next-reward progress").first();
  await meter.waitFor({ timeout: 30000 });
  await meter.evaluate((p) => { p.value = p.max / 2; });
  await meter.screenshot({ animations: "disabled", path: `${process.env.OUT}-${theme}.png` });
  await context.close();
}
await b.close();
