#!/usr/bin/env node
// G1 (mobile rescore plan): on a phone the Pack Counter's bag and its one button share the first screen. On load, at
// 360x800, 390x844 and 412x915, light and dark, for a veteran (scripts/lib/phone-budget-veteran.mjs) and for a fresh
// Level 2 player holding the ticket that level pays, the button's top must sit at or below the bag's bottom, so the
// button never covers the bag, and the button must be whole on screen. A pinned button that still overlaps passes only
// when the bag's series label stays clear above it (the plan's minimum). Exits 1 when any case fails.
//   node --experimental-strip-types --no-warnings scripts/probes/pack-counter-first-screen.mjs --base URL [--out FILE]
// The base is a served build (e.g. `npx vite preview --port 4296 --strictPort`, then http://127.0.0.1:4296/dojo-deckbuilder/).
import { writeFileSync } from "node:fs";
import { CAREER_KEY, createCareerStore, economy } from "../../app/career/career.ts";
import { veteranRecords } from "../lib/phone-budget-veteran.mjs";
import { loadPlaywright } from "../measure/perf-audit.mjs";
import { notesFiledAsRead } from "./shots.mjs";

const { chromium } = loadPlaywright();
const args = process.argv.slice(2);
const flag = (name, fallback) => { const index = args.indexOf(name); return index >= 0 ? args[index + 1] : fallback; };
const base = flag("--base");
const out = flag("--out", null);
if (!base) throw new Error("Pass --base, the URL of a served build.");

const CLOCK = "2026-12-14T15:00:00Z";
const SIZES = [{ width: 360, height: 800 }, { width: 390, height: 844 }, { width: 412, height: 915 }];
const THEMES = ["light", "dark"];
const ORIENTED = { "paper-fu:paper-fu-orientation-v1": JSON.stringify({ completed: true, won: true }) };
/** The counter's one button, whatever it says for this save. */
const COUNTER_BUTTON = /^(Open for 1 ticket|Buy a pack|Earn in Quick Duel|Open pack|Opens at Level|Collected)/;

/** A new career at Level 2, the level that opens the Collection and pays its first Booster Ticket; no pack opened yet. */
function freshWithTicket() {
  const map = new Map();
  const storage = { getItem: (key) => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key) };
  const store = createCareerStore({ storage: () => storage, now: () => new Date("2026-12-13T12:00:00Z"), random: () => 0.42 });
  const merit = economy.levels.find((entry) => entry.level === 2).meritTotal;
  const state = economy.settle({ ...store.get().state, merit }).state;
  store.importState({ ...state, wallet: { ...state.wallet, "booster-ticket": 1 } });
  if (!map.has(CAREER_KEY)) throw new Error("no career written");
  return { ...Object.fromEntries(map), ...ORIENTED };
}

const SAVES = [{ name: "veteran", records: veteranRecords() }, { name: "fresh with a ticket", records: freshWithTicket() }];

async function measure(page) {
  const button = page.getByRole("button", { name: COUNTER_BUTTON }).filter({ visible: true }).first();
  await button.waitFor({ timeout: 30_000 });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(500);
  const cta = await button.boundingBox();
  const name = (await button.innerText()).replace(/\s+/g, " ").trim();
  const bag = await page.locator(".pack-counter-bag .paper-bag").boundingBox();
  const label = await page.locator(".pack-counter-bag .paper-bag-label").boundingBox();
  return { name, ctaTop: Math.round(cta.y), ctaBottom: Math.round(cta.y + cta.height), bagBottom: Math.round(bag.y + bag.height), labelBottom: Math.round(label.y + label.height) };
}

const browser = await chromium.launch();
const report = [];
for (const save of SAVES) for (const size of SIZES) for (const theme of THEMES) {
  const context = await browser.newContext({ viewport: size, isMobile: true, hasTouch: true, colorScheme: theme, reducedMotion: "reduce", serviceWorkers: "block" });
  await context.clock.setFixedTime(new Date(CLOCK));
  await context.addInitScript((records) => { for (const [key, value] of Object.entries(records)) if (!localStorage.getItem(key)) localStorage.setItem(key, value); }, { ...Object.fromEntries(notesFiledAsRead().map(({ key, value }) => [key, value])), ...save.records });
  const page = await context.newPage();
  await page.goto(`${base}#collection/packs`);
  const found = await measure(page).catch((error) => ({ error: String(error.message ?? error).split("\n")[0] }));
  const onScreen = !found.error && found.ctaBottom <= size.height;
  const clear = !found.error && found.ctaTop >= found.bagBottom;
  const labelClear = !found.error && found.labelBottom <= found.ctaTop;
  report.push({ save: save.name, size: `${size.width}x${size.height}`, theme, ...found, pass: onScreen && (clear || labelClear), clear, labelClear, onScreen });
  await context.close();
}
await browser.close();

for (const row of report) console.log(`${row.pass ? "pass" : "FAIL"}  ${row.save.padEnd(20)} ${row.size.padEnd(8)} ${row.theme.padEnd(5)} ${row.error ?? `"${row.name}" top ${row.ctaTop} · bag bottom ${row.bagBottom} · label bottom ${row.labelBottom}`}`);
if (out) writeFileSync(out, JSON.stringify(report, null, 2));
if (report.some((row) => !row.pass)) process.exit(1);
