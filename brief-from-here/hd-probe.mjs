// Ladder chain on phones: measure the run header (status strip), the map band, the pane and the bar while the chain runs.
import { chromium } from "/opt/node-tools/node_modules/playwright/index.mjs";
import { veteranSave } from "/home/user/dojo-deckbuilder/scripts/measure/perf-audit.mjs";
const [theme = "light", size = "390x844", out = "hd"] = process.argv.slice(2);
const [W, H] = size.split("x").map(Number);
const records = veteranSave();
const browser = await chromium.launch();
const touch = W < 1000 || H <= 500;
const c = await browser.newContext({ viewport: { width: W, height: H }, isMobile: touch, hasTouch: touch, colorScheme: theme, reducedMotion: "reduce", deviceScaleFactor: Number(process.env.DPR ?? 1) });
await c.addInitScript(({ records, view }) => { if (sessionStorage.getItem("s")) return; sessionStorage.setItem("s", "1"); for (const [k, v] of Object.entries(records)) localStorage.setItem(k, v); localStorage.setItem("paper-fu:paper-fu-ladder-orders-v1", JSON.stringify({ view })); localStorage.setItem("paper-fu:paper-fu-field-test-v1", JSON.stringify({ run: null, best: { floors: 3, wins: 14, runsWon: 1, byFighter: {} } })); }, { records, view: process.env.VIEW ?? "watch" });
await c.addInitScript((seed) => { let a = seed >>> 0; Math.random = () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }, Number(process.env.SEED ?? 1));
const p = await c.newPage(); p.on("pageerror", (e) => console.log("PAGEERR " + e.message));
await p.goto((process.env.BASE ?? "http://localhost:4173/dojo-deckbuilder/") + "#ladder");
await p.locator(".field-pick-roster button").first().waitFor({ timeout: 15000 });
await p.locator(".field-pick-roster button").nth(3).click();
await p.locator(".field-clock-in button").click(); await p.waitForTimeout(1500);
await p.locator(".field-chain-start").click();
// Wait for a reel in the pane (Watch) or a few log lines (Brief).
for (let i = 0; i < 120; i++) { await p.waitForTimeout(250); if (await p.locator(process.env.VIEW === "brief" ? ".chain-split__brief .orders-log__line" : ".chain-split__pane .bout-reel").count()) break; }
await p.waitForTimeout(Number(process.env.AFTER ?? 1200));
const m = await p.evaluate(() => {
  const box = (sel) => { const e = document.querySelector(sel); if (!e) return null; const b = e.getBoundingClientRect(); return { top: Math.round(b.top), bottom: Math.round(b.bottom), h: Math.round(b.height) }; };
  const view = document.querySelector(".chain-split__view");
  return { viewButton: view && getComputedStyle(view).display !== "none" && view.closest(".chain-split__line") && getComputedStyle(view.closest(".chain-split__line")).display !== "none" ? { text: view.textContent, ...box(".chain-split__view") } : null, header: box(".shell-header, header.app-header, .pf-shell-header"), status: box(".field-run-status"), map: box(".is-chain-split .ladder-map"), pane: box(".chain-split__pane"), bar: box(".chain-split__bar"), tabs: box(".shell-tabbar, nav.tab-bar, .pf-tabbar, .mobile-tabs"), vh: innerHeight, scrollY: Math.round(scrollY) };
});
console.log(theme, size, JSON.stringify(m));
await p.screenshot({ path: `${out}-${theme}-${size}.png` });
if (process.env.PRESS) {
  const inLine = p.locator(".chain-split__line .chain-split__view");
  if (await inLine.isVisible()) await inLine.click();
  else { await p.locator(".chain-split__log > summary").click(); await p.locator(".chain-split__log-panel button", { hasText: /from here/ }).click(); }
  await p.waitForTimeout(Number(process.env.PRESS_WAIT ?? 250));
  console.log("after press:", JSON.stringify(await p.evaluate(() => ({ reel: Boolean(document.querySelector(".chain-split__pane .bout-reel")), brief: Boolean(document.querySelector(".chain-split__brief")), button: [...document.querySelectorAll(".chain-split__view, .chain-split__log-panel button")].map((e) => e.textContent).filter((t) => /from here/.test(t)), saved: JSON.parse(localStorage.getItem("paper-fu:paper-fu-ladder-orders-v1"))?.view }))));
  await p.screenshot({ path: `${out}-pressed-${theme}-${size}.png` });
}
await browser.close();
