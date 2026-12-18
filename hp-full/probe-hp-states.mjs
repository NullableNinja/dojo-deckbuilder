// PR "hp-full-bar" probe: the mat's HP bars at 25/25, 16/25, 8/25 and with a lethal ghost standing, on the built site at
// BASE, through the shots harness's steady context (seeded, frozen clock, reduced motion, veteran save). HP comes from a
// launch position (engine/positions.mjs), not from faked classes. The lethal state starts the opponent at 2 HP and, on
// the phone mat, plays real turns: takes the opponent's opening hit (25 -> 24), starts attacking and taps Attack cards
// until one stands whose preview would K.O. (a real .pm-hp-ghost.is-lethal). The table (tablet, desktop) draws no ghost,
// so its lethal shot is the 1 HP launch position alone.
// Writes <OUT>/<state>-<size>-<theme>.png (the viewport) and <OUT>/report.json (label/bar boxes and computed colours).
import { mkdirSync, writeFileSync } from "node:fs";
const WT = process.env.WT; // the worktree whose shots harness is used (the same for both sides, so the framing matches)
const { shotContext } = await import(`${WT}/scripts/probes/shots.mjs`);
const { loadPlaywright, veteranSave } = await import(`${WT}/scripts/measure/perf-audit.mjs`);
const BASE = process.env.BASE, OUT = process.env.OUT;
mkdirSync(OUT, { recursive: true });
const STEADY = ["--disable-gpu", "--force-color-profile=srgb", "--disable-lcd-text", "--font-render-hinting=none", "--disable-partial-raster", "--disable-skia-runtime-opts"];
const SIZES = [
  { name: "phone-390", width: 390, height: 844, phone: true },
  { name: "phone-landscape", width: 844, height: 390, phone: true },
  { name: "tablet", width: 820, height: 1180, phone: false },
  { name: "desktop", width: 1440, height: 900, phone: false },
];
const STATES = { "hp-25": [25, 25], "hp-16": [16, 16], "hp-8": [8, 8], lethal: [25, 1] };
const launchAt = ([hp, opponentHp]) => ({ mode: "quick-duel", fighterId: "DDB-CHR-CORE-001", opponentId: "DDB-CHR-CORE-002", seed: 7, table: {}, difficulty: "certified", event: { kind: "incident" }, position: { seats: [{ maxHp: 25, hp }, { maxHp: 25, hp: opponentHp }] }, auto: { offer: true } });
const HUD = ".pm-hud, .battle-hud-fighter";

async function openMat(browser, size, theme, launch) {
  const opts = { scale: 2, motion: false, live: false, seed: 20261218, date: "2026-12-14T15:00:00Z", launch };
  const context = await shotContext(browser, { size, theme, saved: veteranSave(), opts });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  page.on("pageerror", (error) => console.log("PAGEERROR", error.message));
  await page.goto(`${BASE}#play`);
  for (let k = 0; k < 10; k += 1) {
    const intro = page.getByRole("button", { name: /^(Fight!|Got it|I'm .*show my hand|Play normally)/ });
    if (await page.locator(HUD).first().isVisible().catch(() => false) && !(await intro.count())) break;
    if (await intro.count()) await intro.first().click().catch(() => {});
    await page.waitForTimeout(1200);
  }
  await page.waitForSelector(HUD, { state: "visible" });
  await page.waitForTimeout(1500);
  return { context, page };
}

/** Takes the opening hit, starts attacking and stands Attack cards until one would K.O. the opponent. */
async function standLethal(page) {
  await page.getByRole("button", { name: /^Take the hit/i }).first().click();
  for (let k = 0; k < 20 && !(await page.locator(".pm-steps").count()); k += 1) await page.waitForTimeout(1000);
  await page.getByRole("button", { name: /^Start attacking/i }).first().click();
  await page.waitForTimeout(1200);
  const cards = page.locator(".phone-mat .pm-fan .pm-card--attack");
  for (let index = 0; index < await cards.count(); index += 1) {
    // The fan's cards overlap, so a pointer click lands on a neighbour; the card's own click is the tap.
    await cards.nth(index).evaluate((card) => card.click());
    await page.waitForTimeout(800);
    if (await page.locator(".pm-hp-ghost.is-lethal").count()) return true;
    await page.keyboard.press("Escape");
    await page.waitForTimeout(400);
  }
  return false;
}

const measure = (page) => page.evaluate(() => [...document.querySelectorAll(".pm-hud")].map((hud) => {
  const bar = hud.querySelector(".pm-hp"), label = hud.querySelector(".pm-hp-value") ?? bar.querySelector("strong");
  const box = (el) => { const r = el.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; };
  const fill = bar.querySelector(".pm-hp-fill");
  return { side: hud.classList.contains("pm-hud--ai") ? "ai" : "player", text: label.textContent, valuetext: bar.getAttribute("aria-valuetext"), bar: box(bar), fill: box(fill), label: box(label), labelInsideBar: bar.contains(label), labelInk: getComputedStyle(label).color, labelBackground: getComputedStyle(label).backgroundColor, track: getComputedStyle(bar).backgroundColor, strip: getComputedStyle(hud).backgroundColor };
}));

const { chromium } = loadPlaywright();
const browser = await chromium.launch({ args: STEADY });
const report = [];
for (const size of SIZES) for (const theme of ["light", "dark"]) for (const [state, seats] of Object.entries(STATES)) {
  const { context, page } = await openMat(browser, size, theme, launchAt(seats));
  const lethal = state === "lethal" && size.phone ? await standLethal(page) : null;
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${OUT}/${state}-${size.name}-${theme}.png`, animations: "disabled", caret: "hide" });
  const desk = await page.evaluate(() => [...document.querySelectorAll(".playtest-shell.mat-v3 .battle-hud-fighter > div > i")].map((track) => getComputedStyle(track).backgroundColor));
  report.push({ state, size: size.name, theme, lethalStood: lethal, phone: await measure(page), deskTracks: desk });
  await context.close();
}
await browser.close();
writeFileSync(`${OUT}/report.json`, JSON.stringify(report, null, 1));
console.log("done", report.length);
