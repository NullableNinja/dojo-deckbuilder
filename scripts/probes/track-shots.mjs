#!/usr/bin/env node
// Screenshots of a fighter's Personnel Track (docs/design/gold-stars-fighter-track.md) on the Personnel File and the
// Forge's Upgrade a fighter screen, at the push's six sizes, light and dark, plus the rank-up stamp on the Forge. Report only.
//   node --experimental-strip-types --no-warnings scripts/probes/track-shots.mjs --base http://localhost:4173/ --out DIR
// The save is a Level 30 career with one fighter at track level 5 (Defense Specialty), built through the real career
// economy and Workshop rules, never typed in by hand.
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { CAREER_KEY, createCareerStore, economy } from "../../app/career/career.ts";
import { emptyWorkshop, fileTrackLevel, forStorage, stampWallet } from "../../app/forge/workshop.ts";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const args = process.argv.slice(2);
const flag = (name, fallback) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : fallback; };
const base = flag("--base"); const out = flag("--out");
const FIGHTER = "DDB-CHR-CORE-001";
const SIZES = [["phone-360", 360, 800, true], ["phone-390", 390, 844, true], ["phone-412", 412, 915, true], ["landscape-844", 844, 390, true], ["tablet-820", 820, 1180, true], ["desktop-1440", 1440, 900, false]];

function records() {
  const map = new Map();
  const storage = { getItem: (key) => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key) };
  const store = createCareerStore({ storage: () => storage, now: () => new Date("2026-12-18T12:00:00Z"), random: () => 0.42 });
  const merit = economy.levels.find((entry) => entry.level === 30).meritTotal;
  store.importState(economy.settle({ ...store.get().state, merit }).state);
  const state = store.get().state;
  let workshop = emptyWorkshop();
  for (const stat of [null, "Defense", null, null, null]) {
    const result = fileTrackLevel(workshop, stampWallet(workshop, state), FIGHTER, { seals: new Set(["bronze", "silver"]), stat, at: "2026-12-18T11:00:00.000Z", visit: "seed" });
    if (result.error) throw new Error(result.error);
    workshop = result.workshop;
  }
  const saved = Object.fromEntries(map);
  saved["paper-fu:paper-fu-forge-workshop-v1"] = JSON.stringify(forStorage(workshop));
  saved["paper-fu:paper-fu-personnel-v1"] = JSON.stringify({ version: 2, fighters: { [FIGHTER]: { matches: 9, wins: 6, damage: 140, biggest: 9, fastestWin: 7, cards: {}, lastPlayed: "2026-12-18T10:00:00.000Z", payGrade: 0 } }, filed: [] });
  saved["paper-fu:paper-fu-orientation-v1"] = JSON.stringify({ completed: true, won: true });
  if (!saved[CAREER_KEY]) throw new Error("no career written");
  return saved;
}

mkdirSync(out, { recursive: true });
const seeded = records();
const browser = await chromium.launch();
const report = [];
for (const [label, width, height, mobile] of SIZES) for (const theme of ["light", "dark"]) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, colorScheme: theme, reducedMotion: "reduce", isMobile: mobile, hasTouch: mobile, serviceWorkers: "block" });
  await context.addInitScript((saved) => { try { if (sessionStorage.getItem("seeded")) return; sessionStorage.setItem("seeded", "1"); for (const [k, v] of Object.entries(saved)) localStorage.setItem(k, v); } catch (error) { console.error("seeding failed", error); } }, seeded);
  const page = await context.newPage();
  const errors = []; page.on("pageerror", (e) => errors.push(e.message));
  for (const [screen, hash, open] of [["personnel", `personnel/${FIGHTER}`, async () => { await page.getByRole("tab", { name: /^Record/ }).click(); await page.waitForTimeout(400); }], ["forge", `forge/fighter/${FIGHTER}`, async () => {}]]) {
    await page.goto(`${base}#${hash}`);
    await page.waitForSelector(".shell-top", { timeout: 20000 });
    await page.waitForTimeout(1500);
    await open();
    const track = page.locator(".track").first();
    await track.waitFor({ timeout: 10000 });
    // Two viewport shots: the track's head (rank ladder, Specialty, the button), then its list of levels.
    const name = `track-${screen}-${label}-${theme}.png`;
    for (const [part, selector] of [["head", ".track .workshop-fighter__head"], ["levels", ".track .track-level[data-rung='next']"]]) {
      await page.locator(selector).first().evaluate((node) => node.scrollIntoView({ block: "center" }));
      await page.waitForTimeout(300);
      await page.screenshot({ path: `${out}/${name.replace(".png", `-${part}.png`)}` });
    }
    const check = await track.evaluate((node) => ({
      sideways: document.documentElement.scrollWidth > innerWidth + 1,
      small: [...node.querySelectorAll("button, input[type=radio]")].map((el) => (el.type === "radio" ? el.closest("label") : el)).filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && (r.height < 44 || r.width < 44); }).map((el) => `${(el.textContent || "").trim().slice(0, 24)} ${Math.round(el.getBoundingClientRect().width)}x${Math.round(el.getBoundingClientRect().height)}`),
    }));
    report.push({ name, ...check, errors: [...errors] });
    if (screen !== "forge") continue;
    // The rank-up moment: filing level 6 completes Specialist. Reduced motion is on, so this is the still stamp.
    await page.getByRole("button", { name: /^File level 6/ }).click();
    await page.locator(".track .rank-up").first().evaluate((node) => node.scrollIntoView({ block: "center" }));
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${out}/${name.replace(".png", "-rankup.png")}` });
  }
  await context.close();
}
await browser.close();
writeFileSync(`${out}/track-report.json`, JSON.stringify(report, null, 2));
for (const r of report) console.log(r.name, r.sideways ? "SIDEWAYS" : "", r.small.length ? `SMALL ${r.small.join("; ")}` : "", r.errors.length ? `ERR ${r.errors[0]}` : "");
