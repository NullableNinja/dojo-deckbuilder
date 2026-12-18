// Shared setup for the PR 293 fix probes: a seeded, frozen-clock, reduced-motion context from the shots harness, with a
// launch request that opens #play straight into a Quick Duel at a set HP for each seat (engine/positions.mjs).
import { shotContext } from "/tmp/claude-0/s/323206770752/scratchpad/wt-p2-state-tokens/scripts/probes/shots.mjs";
import { loadPlaywright, veteranSave } from "/tmp/claude-0/s/323206770752/scratchpad/wt-p2-state-tokens/scripts/measure/perf-audit.mjs";
export const STEADY = ["--disable-gpu", "--force-color-profile=srgb", "--disable-lcd-text", "--font-render-hinting=none", "--disable-partial-raster", "--disable-skia-runtime-opts"];
export const SIZES = { tablet: { name: "tablet", width: 820, height: 1180, phone: false }, desktop: { name: "desktop", width: 1440, height: 900, phone: false } };
export const launchAt = (hp, opponentHp, maxHp = 30) => ({ mode: "quick-duel", fighterId: "DDB-CHR-CORE-001", opponentId: "DDB-CHR-CORE-002", seed: 7, table: {}, difficulty: "certified", event: { kind: process.env.KIND || "incident" }, position: { seats: [{ maxHp, hp }, { maxHp, hp: opponentHp }] }, auto: { offer: true } });
export async function browser() { const { chromium } = loadPlaywright(); return chromium.launch({ args: STEADY }); }
export async function openMat(b, base, { size, theme, launch }) {
  const opts = { scale: 1, motion: false, live: false, seed: 20261218, date: "2026-12-14T15:00:00Z", launch };
  const context = await shotContext(b, { size, theme, saved: veteranSave(), opts });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  page.on("pageerror", (e) => console.log("PAGEERROR", e.message));
  await page.goto(base + "#play");
  for (let k = 0; k < 8; k++) {
    if (await page.locator(".battle-hud-fighter").first().isVisible().catch(() => false) && !(await page.getByRole("button", { name: /^(Fight!|Got it|I'm .*show my hand)/ }).count())) break;
    const go = page.getByRole("button", { name: /^(Fight!|Got it|I'm .*show my hand|Play normally)/ });
    if (await go.count()) await go.first().click().catch(() => {});
    await page.waitForTimeout(1200);
  }
  await page.waitForSelector(".battle-hud-fighter", { state: "visible" });
  await page.waitForTimeout(1500);
  return { context, page };
}
