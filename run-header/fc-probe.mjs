// Ladder Watch chain until the Finish it prompt shows; measure the choice buttons against the pane that holds them.
import { chromium } from "/opt/node-tools/node_modules/playwright/index.mjs";
import { veteranSave } from "/home/user/dojo-deckbuilder/scripts/measure/perf-audit.mjs";
const [theme = "light", size = "390x844", out = "fc"] = process.argv.slice(2);
const [W, H] = size.split("x").map(Number);
const records = veteranSave();
const browser = await chromium.launch();
const touch = W < 1000 || H <= 500;
const c = await browser.newContext({ viewport: { width: W, height: H }, isMobile: touch, hasTouch: touch, colorScheme: theme, reducedMotion: "reduce", deviceScaleFactor: Number(process.env.DPR ?? 1) });
await c.addInitScript(({ records }) => { if (sessionStorage.getItem("s")) return; sessionStorage.setItem("s", "1"); for (const [k, v] of Object.entries(records)) localStorage.setItem(k, v); localStorage.removeItem("paper-fu:paper-fu-ladder-finish-it-v1"); localStorage.setItem("paper-fu:paper-fu-ladder-orders-v1", JSON.stringify({ view: "watch" })); localStorage.setItem("paper-fu:paper-fu-field-test-v1", JSON.stringify({ run: null, best: { floors: 3, wins: 14, runsWon: 1, byFighter: {} } })); }, { records });
if (process.env.SEED) await c.addInitScript((seed) => { let a = seed >>> 0; Math.random = () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }, Number(process.env.SEED));
const p = await c.newPage(); p.on("pageerror", (e) => console.log("PAGEERR " + e.message));
await p.goto((process.env.BASE ?? "http://localhost:4173/dojo-deckbuilder/") + "#ladder");
await p.locator(".field-pick-roster button").first().waitFor({ timeout: 15000 });
await p.locator(".field-pick-roster button").nth(Number(process.env.PICK ?? 3)).click();
await p.locator(".field-clock-in button").click(); await p.waitForTimeout(1500);
await p.locator(".field-chain-start").click();
let found = false;
for (let i = 0; i < 400 && !found; i++) {
  await p.waitForTimeout(300);
  const s4 = p.locator(".chain-split__pane .bout-reel__speeds button", { hasText: "4×" }); if (await s4.count()) await s4.first().click().catch(() => {});
  found = (await p.locator(".chain-split__pane .finish-it").count()) > 0;
  if (!found && i % 10 === 5) { const go = p.getByRole("button", { name: /^(Resume auto-continue|Keep going|Carry on|Auto-continue)/ }).first(); if (await go.count() && await go.isVisible()) await go.click().catch(() => {}); }
}
if (!found) { console.log(theme, size, "no prompt"); await browser.close(); process.exit(0); }
await p.waitForTimeout(800);
const m = await p.evaluate(() => {
  const box = (e) => { const b = e.getBoundingClientRect(); return { top: Math.round(b.top), bottom: Math.round(b.bottom), h: Math.round(b.height) }; };
  const reel = document.querySelector(".chain-split__pane .bout-reel--inline"), pane = document.querySelector(".chain-split__pane");
  const r = box(reel), pb = box(pane), clip = { top: Math.max(r.top, pb.top), bottom: Math.min(r.bottom, pb.bottom) }, buttons = [...document.querySelectorAll(".chain-split__pane .finish-it__choice")].map(box);
  const shown = buttons.map((b) => Math.max(0, Math.min(b.bottom, clip.bottom, innerHeight) - Math.max(b.top, clip.top)));
  const hp = [...document.querySelectorAll(".chain-split__pane .reel-hp")].map((e) => { const b = box(e); return { ...b, shown: Math.max(0, Math.min(b.bottom, clip.bottom) - Math.max(b.top, clip.top)) }; });
  const offer = document.querySelector(".chain-split__pane .finish-it");
  return { hp, offer: box(offer), stage: box(document.querySelector(".chain-split__pane .bout-reel__stage")), scrollTop: reel.scrollTop, pane: box(pane), reel: clip, reelScroll: reel.scrollHeight, buttons, shownPx: shown, countdown: document.querySelector(".finish-it__countdown")?.textContent ?? null };
});
console.log(theme, size, JSON.stringify(m));
if (process.env.DUMP) console.log("dump", JSON.stringify(await p.evaluate(() => { const reel = document.querySelector(".chain-split__pane .bout-reel--inline"); const cs = (e) => { const c = getComputedStyle(e); return { cls: String(e.className).slice(0, 60), h: Math.round(e.getBoundingClientRect().height), height: c.height, minH: c.minHeight, maxH: c.maxHeight, overflow: c.overflowY, display: c.display }; }; const chain = []; for (let e = reel; e && !e.classList.contains("field-board"); e = e.parentElement) chain.push(cs(e)); return { chain, kids: [...reel.children].map(cs) }; })));
await p.screenshot({ path: `${out}-${theme}-${size}.png` });
if (process.env.WAIT) {
  if (process.env.WAIT === "tap") await p.locator(".chain-split__pane .finish-it__title").click();
  const t0 = Date.now(); let gone = false;
  while (Date.now() - t0 < 14000 && !gone) { await p.waitForTimeout(250); gone = (await p.locator(".chain-split__pane .finish-it").count()) === 0; }
  console.log(process.env.WAIT === "tap" ? "tapped:" : "left alone:", gone ? `let it play after ${((Date.now() - t0) / 1000).toFixed(1)}s` : "still waiting after 14s", "| countdown now:", await p.locator(".finish-it__countdown").count() ? await p.locator(".finish-it__countdown").textContent() : "none");
}
await browser.close();
