// PR 293, second review: every disabled button the lead listed, drawn with the real stylesheets. Visiting the pages that
// load them (the app is one page, so their CSS stays), then a fixture panel holds each button in the markup its page uses
// (class names and wrapping context as in the .tsx), disabled, plus the live Gold Star spend for reference. Captured at
// 390x844 and 1440x900, light and dark, with each button's computed look.
import { mkdirSync, writeFileSync } from "node:fs";
import { shotContext } from "/tmp/claude-0/s/323206770752/scratchpad/wt-293b/scripts/probes/shots.mjs";
import { veteranSave } from "/tmp/claude-0/s/323206770752/scratchpad/wt-293b/scripts/measure/perf-audit.mjs";
import { browser } from "./hud-lib.mjs";
const BASE = process.env.BASE, OUT = process.env.OUT;
mkdirSync(OUT, { recursive: true });
const FIXTURES = [
  ["qr-start", '<button type="button" class="bout-fight qr-start" disabled>Start the review</button>'],
  ["sp-filter-clear", '<button type="button" class="button ghost sp-filter-clear" disabled>Clear filters</button>'],
  ["workshop", '<div class="workshop"><button type="button" class="button" aria-disabled="true">Workshop step</button></div>'],
  ["track", '<div class="track"><button type="button" class="button" aria-disabled="true">Track step</button></div>'],
  ["field-reward-accept", '<button type="button" class="button primary field-reward-accept" disabled>Take this reward</button>'],
  ["field-clock-in", '<div class="field-clock-in"><button type="button" class="button primary" disabled>Clock in</button></div>'],
  ["career-record-code", '<div class="career-record-code"><button type="button" class="button" disabled>Copy the code</button></div>'],
  ["pack-counter-open", '<button type="button" class="button primary pack-counter-open" disabled>Open the pack</button>'],
  ["forge-gold-spend blocked", '<button type="button" class="button forge-gold-spend" aria-disabled="true">Improve for ★<small>3 Gold Stars</small></button>'],
  ["forge-gold-spend live", '<button type="button" class="button forge-gold-spend">Improve for ★<small>3 Gold Stars</small></button>'],
];
const report = [];
const b = await browser();
for (const [w, h] of [[390, 844], [1440, 900]]) for (const theme of ["light", "dark"]) {
  const context = await shotContext(b, { size: { width: w, height: h, phone: w < 800 }, theme, saved: veteranSave(), opts: { scale: 1, seed: 20261218, date: "2026-12-14T15:00:00Z" } });
  const page = await context.newPage();
  for (const route of ["#today/review", "#cards", "#ladder", "#settings", "#collection/packs", "#forge"]) { await page.goto(BASE + route); await page.waitForTimeout(3000); }
  const looks = await page.evaluate((fixtures) => {
    const panel = document.createElement("section");
    panel.id = "probe-disabled";
    panel.style.cssText = "position:fixed;inset:0;z-index:2147483647;display:grid;align-content:start;gap:10px;padding:16px;overflow:auto;background:var(--pf-canvas)";
    for (const [name, html] of fixtures) { const row = document.createElement("div"); row.dataset.name = name; row.style.cssText = "display:grid;gap:4px"; row.innerHTML = html; panel.append(row); }
    document.body.append(panel);
    return fixtures.map(([name]) => { const button = panel.querySelector(`[data-name="${name}"] button`); const cs = getComputedStyle(button); return { name, opacity: cs.opacity, color: cs.color, background: cs.backgroundColor, border: `${cs.borderTopStyle} ${cs.borderTopColor}`, shadow: cs.boxShadow, cursor: cs.cursor }; });
  }, FIXTURES);
  report.push({ size: `${w}x${h}`, theme, looks });
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}/disabled-${w}x${h}-${theme}.png`, animations: "disabled", caret: "hide" });
  await context.close();
}
writeFileSync(`${OUT}/disabled.json`, JSON.stringify(report, null, 1));
await b.close();
console.log("done");
