#!/usr/bin/env node
// The Pack Counter's opening, scenario by scenario, as a player sees it (#227: the counter's opening hook and ceremony
// moved to app/collection/career-pack-opening.tsx, shared with the first pack). Run it against two builds and compare
// the JSON: a refactor must report the same outcome for every scenario. Report only.
//   node --experimental-strip-types --no-warnings scripts/probes/pack-counter-scenarios.mjs --base URL --out FILE
// Scenarios, each from its own fresh save at 390x844: open a pack (cards, foils, tickets left), open another from the
// summary, buy and open with no ticket, a pack that completes a series, a pack with a foil, Escape and × before the
// summary, and where focus lands after each close. Saves are built through the real career store and economy.
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { CAREER_KEY, createCareerStore, economy } from "../../app/career/career.ts";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const args = process.argv.slice(2);
const flag = (name, fallback) => { const index = args.indexOf(name); return index >= 0 ? args[index + 1] : fallback; };
const base = flag("--base");
const out = flag("--out", null);
if (!base) throw new Error("Pass --base, the URL of a served build.");
const TICKET = "booster-ticket";

/** A Level 30 career (every series open), changed by `adjust`, as the storage records a browser would hold, and the
 *  career as the browser will read it back (the store keeps its own seed, made from `random`). */
function careerWith(adjust, random = 0.42) {
  const map = new Map();
  const storage = { getItem: (key) => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key) };
  const storeFor = () => createCareerStore({ storage: () => storage, now: () => new Date("2026-12-18T12:00:00Z"), random: () => random });
  const store = storeFor();
  const merit = economy.levels.find((entry) => entry.level === 30).meritTotal;
  const veteran = economy.settle({ ...store.get().state, merit }).state;
  store.importState(economy.settle(adjust(veteran)).state);
  if (!map.has(CAREER_KEY)) throw new Error("no career written");
  return { records: { ...Object.fromEntries(map), "paper-fu:paper-fu-orientation-v1": JSON.stringify({ completed: true, won: true }) }, state: storeFor().get().state };
}
const saveWith = (adjust) => careerWith(adjust).records;

const series = economy.seriesStatus(economy.settle({ ...economy.newCareer({ profileId: "probe", createdAt: "2026-12-18T12:00:00Z", rngSeed: 1 }), merit: 1e6 }).state).find((entry) => entry.unlocked && !entry.complete);
const withTickets = (count) => (state) => ({ ...state, wallet: { ...state.wallet, [TICKET]: count } });
/** A save whose next pack of the series holds a foil (rolled by the real opener on the career as it will be read), so
 *  the foil scenario is fixed. */
function foilSave() {
  for (let step = 1; step < 2000; step += 1) {
    const career = careerWith((state) => ({ ...state, wallet: { ...state.wallet, [TICKET]: 1 } }), step / 2000);
    if (economy.openBooster(career.state, series.id).foils?.length) return career.records;
  }
  throw new Error("no foil seed found");
}
/** All but the last three cards of the series already filed, so the next pack completes it. */
const nearlyComplete = (state) => ({ ...state, opened: [...state.opened, ...economy.boosters.find((pack) => pack.id === series.id).cards.map((card) => card.catalogId).slice(3)] });

const SCENARIOS = [
  { name: "open, then open another", save: withTickets(3), steps: ["open", "tear", "revealAll", "summary", "another", "tear", "revealAll", "summary", "done"] },
  { name: "buy and open with no ticket", save: withTickets(0), steps: ["buy", "tear", "revealAll", "summary", "done"] },
  { name: "a pack that completes the series", save: (state) => withTickets(2)(nearlyComplete(state)), steps: ["open", "tear", "revealAll", "summary", "done"] },
  { name: "a pack with a foil", records: foilSave, steps: ["open", "tear", "revealAll", "summary", "done"] },
  { name: "Escape before the summary", save: withTickets(1), steps: ["open", "escape"] },
  { name: "the × before the summary", save: withTickets(1), steps: ["open", "close"] },
];

const focusOf = (page) => page.evaluate(() => { const element = document.activeElement; return element && element !== document.body ? `${element.tagName.toLowerCase()}.${[...element.classList].join(".")} "${element.textContent.trim().replace(/\s+/g, " ").slice(0, 40)}"` : "body"; });

async function step(page, name) {
  const button = (label) => page.getByRole("button", { name: label }).filter({ visible: true }).first();
  if (name === "open") return button(/^Open for 1 ticket/).click();
  if (name === "buy") return button(/^Buy a pack/).click();
  if (name === "tear") return button("Tear it open").click();
  if (name === "revealAll") return button("Reveal all").click();
  if (name === "another") return button(/Open another for 1 ticket/).click();
  if (name === "done") return button("Done").click();
  if (name === "escape") return page.keyboard.press("Escape");
  if (name === "close") return page.locator(".pack-ceremony-close").click();
  if (name === "summary") {
    await button("Done").waitFor({ timeout: 15000 });
    const foils = await page.locator(".pack-card-foil-badge").count();
    return `${await page.locator(".pack-ceremony-actions").innerText()} · foils shown: ${foils}`;
  }
  throw new Error(`unknown step ${name}`);
}

const browser = await chromium.launch();
const report = [];
for (const scenario of SCENARIOS) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: "reduce", serviceWorkers: "block" });
  await context.addInitScript((saved) => { if (sessionStorage.getItem("seeded")) return; sessionStorage.setItem("seeded", "1"); for (const [key, value] of Object.entries(saved)) localStorage.setItem(key, value); }, scenario.records ? scenario.records() : saveWith(scenario.save));
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${base}#collection/packs/${series.id}`);
  await page.locator(".pack-counter-open").waitFor({ timeout: 30000 });
  const summaries = [];
  for (const name of scenario.steps) {
    const said = await step(page, name);
    if (typeof said === "string") summaries.push(said.replace(/\s+/g, " ").trim());
    await page.waitForTimeout(400);
  }
  await page.waitForTimeout(400);
  report.push({
    scenario: scenario.name, summaries,
    ceremonyOpen: await page.locator(".pack-ceremony").count() > 0,
    focusAfter: await focusOf(page),
    counter: (await page.locator(".pack-counter-wallet, .pack-counter-count").allInnerTexts()).map((text) => text.replace(/\s+/g, " ").trim()),
    completeStamp: await page.getByText("Series complete").count() > 0,
    errors,
  });
  await context.close();
}
await browser.close();
console.log(JSON.stringify(report, null, 2));
if (out) writeFileSync(out, JSON.stringify(report, null, 2));
