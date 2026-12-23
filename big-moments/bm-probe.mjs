// Ladder chain on the default Standing Orders (Brief view) until a big moment hands the run back: the floor boss
// (TARGET=before-boss) or a rare find (TARGET=rare-find). Screenshot the card and measure its buttons.
// SHEET=1 instead opens Standing Orders with "Let orders decide everything" on and shoots the sheet.
import { chromium } from "/opt/node-tools/node_modules/playwright/index.mjs";
import { veteranSave } from "/home/user/dojo-deckbuilder/scripts/measure/perf-audit.mjs";
const [theme = "light", size = "390x844", out = "bm"] = process.argv.slice(2);
const TARGET = process.env.TARGET ?? "before-boss";
const [W, H] = size.split("x").map(Number);
const records = veteranSave();
const browser = await chromium.launch();
const touch = W < 1000 || H <= 500;
const c = await browser.newContext({ viewport: { width: W, height: H }, isMobile: touch, hasTouch: touch, colorScheme: theme, reducedMotion: "reduce", deviceScaleFactor: Number(process.env.DPR ?? 1) });
await c.addInitScript(({ records }) => { if (sessionStorage.getItem("s")) return; sessionStorage.setItem("s", "1"); for (const [k, v] of Object.entries(records)) localStorage.setItem(k, v); localStorage.setItem("paper-fu:paper-fu-ladder-orders-v1", JSON.stringify({ view: "brief" })); localStorage.setItem("paper-fu:paper-fu-field-test-v1", JSON.stringify({ run: null, best: { floors: 3, wins: 14, runsWon: 1, byFighter: {} } })); }, { records });
if (process.env.SEED) await c.addInitScript((seed) => { let a = seed >>> 0; Math.random = () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }, Number(process.env.SEED));
const p = await c.newPage(); p.on("pageerror", (e) => console.log("PAGEERR " + e.message));
await p.goto((process.env.BASE ?? "http://localhost:4173/dojo-deckbuilder/") + "#ladder");
await p.locator(".field-pick-roster button").first().waitFor({ timeout: 15000 });
await p.locator(".field-pick-roster button").nth(Number(process.env.PICK ?? 3)).click();
await p.locator(".field-clock-in button").click(); await p.waitForTimeout(1500);
if (process.env.SHEET) {
  await p.locator(".field-orders-link").first().click();
  await p.locator(".orders-decide-all input").check({ force: true });
  await p.locator(".orders-decide-all").scrollIntoViewIfNeeded();
  await p.waitForTimeout(300);
  const m = await p.evaluate(() => ({ decideAll: document.querySelector(".orders-decide-all input").checked, disabled: [...document.querySelectorAll(".orders-option input:disabled")].length, rowH: Math.round(document.querySelector(".orders-decide-all").getBoundingClientRect().height) }));
  console.log(theme, size, "sheet", JSON.stringify(m));
  await p.screenshot({ path: `${out}-sheet-${theme}-${size}.png` });
  await browser.close(); process.exit(0);
}
// The first press starts on the recommended orders (the default: big moments on).
await p.locator(".field-chain-start").click();
let reason = null;
for (let i = 0; i < 600 && reason !== TARGET; i++) {
  await p.waitForTimeout(250);
  reason = await p.evaluate(() => { const card = document.querySelector(".chain-stop"); return card ? [...card.classList].find((name) => name.startsWith("is-"))?.slice(3) ?? null : null; });
  if (reason && reason !== TARGET) {
    // Another handoff: press on through it (the card's Auto-continue), or pick at a rare find when hunting the boss.
    const go = p.locator(".chain-stop__actions button", { hasText: /^Auto-continue$/ });
    if (await go.count()) await go.first().click().catch(() => {});
    else { console.log(theme, size, "stopped at", reason); break; }
    reason = null;
  }
}
if (reason !== TARGET) { console.log(theme, size, "never reached", TARGET); await browser.close(); process.exit(0); }
await p.waitForTimeout(600);
const m = await p.evaluate(() => {
  const box = (e) => { const b = e.getBoundingClientRect(); return { text: e.textContent.trim().slice(0, 24), top: Math.round(b.top), bottom: Math.round(b.bottom), w: Math.round(b.width), h: Math.round(b.height) }; };
  const card = document.querySelector(".chain-stop");
  return { heading: card.querySelector("h2").textContent, focused: document.activeElement?.id, actions: [...card.querySelectorAll(".chain-stop__actions button")].map(box), offers: [...card.querySelectorAll(".chain-stop__choice button")].map(box), vh: innerHeight };
});
console.log(theme, size, TARGET, JSON.stringify(m));
await p.screenshot({ path: `${out}-${TARGET}-${theme}-${size}.png`, fullPage: Boolean(process.env.FULL) });
if (process.env.TAP) {
  // One tap: the bout by hand (the boss), or the first offer (a rare find).
  const where = () => p.evaluate(() => { const run = JSON.parse(localStorage.getItem("paper-fu:paper-fu-field-test-v1")).run; return { stop: run.stop, kit: run.deck?.length ?? null, equipment: run.equipment?.length, boons: run.boons?.length }; });
  console.log("before tap:", JSON.stringify(await where()));
  if (TARGET === "before-boss") await p.locator(".chain-stop__actions button", { hasText: "Fight it yourself" }).click();
  else await p.locator(".chain-stop__choice button").first().click();
  await p.waitForTimeout(2500);
  console.log("after tap run:", JSON.stringify(await where()));
  await p.screenshot({ path: `${out}-after-tap-${TARGET}-${theme}-${size}.png` });
  console.log("after tap:", await p.evaluate(() => ({ heading: document.querySelector(".chain-stop h2, .field-stage h2")?.textContent, log: [...document.querySelectorAll(".orders-log__line")].slice(-3).map((e) => e.textContent), hash: location.hash, card: Boolean(document.querySelector(".chain-stop")), running: Boolean(document.querySelector(".chain-split__bar")), mat: Boolean(document.querySelector(".mat-table, .phone-mat, .game-mat")) })));
}
await browser.close();
