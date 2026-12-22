// Shoots the hand locks (mat-clunky PR 3) on the real mat, from the seeded lock positions in
// tests/fixtures/mat-lock-positions.mjs: Stapled after a Block, and the Combo that ends your Attacks (before and after
// the tap). The lock notice is a toast that lives a few seconds, so each shot is taken the moment the lock tab or chip
// and the notice are both up, which the general harness's settle step cannot time.
//
//   npm run build && node scripts/probes/lock-shots.mjs [--out DIR] [--sizes phone-390,desktop] [--themes light,dark]
//
// Uses the shots harness's own context (veteran save, seeded randomness, fixed clock). A test fixture only: the
// positions open through the ordinary launch queue as a practice event, so no build ships them.
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { SIZES, parseArgs, shotContext } from "./shots.mjs";
import { loadPlaywright, serveDist, veteranSave } from "../measure/perf-audit.mjs";
import { lockLaunch } from "../../tests/fixtures/mat-lock-positions.mjs";

const JAB = '[data-tour="hand-card"][data-tour-card="DDB-STA-CORE-003"]';
const TO_YELL = '[data-tour="dock-to-yell"]';
const LOCKED = ".pm-lock-tab, .sf-why, .tf-why";
/** Each scene: its position, the taps that reach the lock, and what must be on screen for the shot. */
const SCENES = [
  { name: "staple", position: "staple", taps: [".face-off-go", TO_YELL, JAB, '[data-tour="dock-use"]'], ready: LOCKED, notice: true },
  { name: "combo-before", position: "combo", taps: [".face-off-go", TO_YELL], ready: ".combo-warning", notice: false },
  { name: "combo-after", position: "combo", taps: [".face-off-go", TO_YELL, "button.is-combo"], ready: LOCKED, notice: true },
];

const flag = (name, fallback) => { const at = process.argv.indexOf(name); return at >= 0 ? process.argv[at + 1] : fallback; };
const out = resolve(flag("--out", "shots/locks"));
const sizes = flag("--sizes", "phone-390,desktop").split(",").map((name) => SIZES.find((size) => size.name === name));
const themes = flag("--themes", "light,dark").split(",");
mkdirSync(out, { recursive: true });

const server = await serveDist(resolve("dist"));
const browser = await loadPlaywright().chromium.launch();
let failed = 0;
for (const scene of SCENES) for (const size of sizes) for (const theme of themes) {
  const opts = { ...parseArgs(["--routes", "play"]), launch: lockLaunch(scene.position) };
  const context = await shotContext(browser, { size, theme, saved: veteranSave(), opts });
  const page = await context.newPage();
  const file = `${scene.name}-${size.name}-${theme}.png`;
  try {
    await page.goto(`${server.origin}${server.base}#play`);
    for (const tap of scene.taps) { await page.locator(tap).first().click({ timeout: 15000 }); await page.waitForTimeout(900); }
    await page.locator(scene.ready).first().waitFor({ timeout: 15000 });
    if (scene.notice) await page.locator(".paper-toast-stack > :not(.save-trouble)").first().waitFor({ timeout: 4000 });
    await page.screenshot({ path: `${out}/${file}` });
    console.log(`✓ ${file}`);
  } catch (error) { failed += 1; console.log(`✗ ${file}: ${String(error.message).split("\n")[0]}`); }
  await context.close();
}
await browser.close();
server.close();
process.exit(failed ? 1 : 0);
