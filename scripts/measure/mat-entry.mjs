#!/usr/bin/env node
// Mat entry from a desk (docs/decisions/speed-battle.md B32): how long a player waits from the tap on a desk's Fight
// button (the Daily Bout desk, a Job Board posting) to the first frame that shows the mat's face-off Fight! button, on the
// phone profile (390x844 at DPR 3, touch, CPU 4x slower; Fast 3G with --network). Also the screen transition's update
// length and any console error (a transition that times out logs "Screen transition failed").
//
//   npm run perf:mat-entry                                  this build's dist/, both desks, 5 taps each
//   npm run perf:mat-entry -- --ab base-dist,head-dist      two builds, taps interleaved (base, head, base, ...)
//   npm run perf:mat-entry -- --from daily --runs 9 --network --out reports/mat-entry.json
//
// "Painted" is the first animation frame after the Fight! button is in the page: no frame runs while a transition's
// update is pending, so a button laid out behind a frozen screen does not count until the player can see it.
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { saveEntries, serveDist, veteranSave } from "./perf-audit.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../..");
const { chromium } = createRequire(import.meta.url)("playwright");
const args = process.argv.slice(2);
const flag = (name, fallback) => { const index = args.indexOf(name); return index >= 0 ? args[index + 1] : fallback; };
const OPTIONS = {
  builds: (flag("--ab", null) ?? flag("--dist", join(ROOT, "dist"))).split(","),
  desks: flag("--from", "daily,jobs").split(","),
  runs: Number(flag("--runs", 5)),
  network: args.includes("--network"),
  /** Ms on the desk before the tap: a player reading it (and the desk's warm-up running). */
  readMs: Number(flag("--read", 3000)),
  out: flag("--out", null),
};

// DevTools "Fast 3G" (as scripts/measure/battle-perf.mjs).
const FAST_3G = { offline: false, latency: 562.5, downloadThroughput: (1.6 * 1000 * 1000 / 8) * 0.9, uploadThroughput: (750 * 1000 / 8) * 0.9 };
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, serviceWorkers: "block", ignoreHTTPSErrors: true };

/** Each desk: its address and the button that opens the mat from it. */
const DESKS = {
  daily: { hash: "#daily", fight: ".bout-fight" },
  jobs: { hash: "#jobs", fight: ".job-take.primary" },
};

/** In the page before the app: the Fight! button's first painted frame, and each screen transition's update length. */
function instruments() {
  const perf = { transitions: [], painted: null };
  window.__matEntry = perf;
  const fightShown = () => [...document.querySelectorAll("button")].some((button) => /Fight!/.test(button.textContent ?? ""));
  new MutationObserver((_, observer) => {
    if (!fightShown()) return;
    observer.disconnect();
    requestAnimationFrame(() => { perf.painted = performance.now(); });
  }).observe(document, { subtree: true, childList: true, characterData: true });
  const start = document.startViewTransition?.bind(document);
  if (!start) return;
  document.startViewTransition = (update) => {
    const record = { at: performance.now(), update: null };
    perf.transitions.push(record);
    return start(async () => { const began = performance.now(); try { await update?.(); } finally { record.update = performance.now() - began; } });
  };
}

async function tapOnce(browser, base, desk) {
  const context = await browser.newContext(PHONE);
  await context.addInitScript((entries) => {
    try {
      if (sessionStorage.getItem("mat-entry-seeded")) return;
      sessionStorage.setItem("mat-entry-seeded", "1");
      for (const { key, value } of entries) localStorage.setItem(key, value);
    } catch (error) { console.warn("mat-entry: storage blocked, a fresh player is measured", error); }
  }, saveEntries(veteranSave()));
  await context.addInitScript(instruments);
  const page = await context.newPage();
  page.setDefaultTimeout(60_000);
  const errors = [];
  page.on("console", (message) => { if (message.type() === "error") errors.push(message.text().slice(0, 200)); });
  page.on("pageerror", (error) => errors.push(error.message.slice(0, 200)));
  const cdp = await context.newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  if (OPTIONS.network) { await cdp.send("Network.enable"); await cdp.send("Network.emulateNetworkConditions", FAST_3G); }
  await page.goto(base + DESKS[desk].hash);
  const fight = page.locator(DESKS[desk].fight).first();
  await fight.waitFor({ state: "visible" });
  await page.waitForTimeout(OPTIONS.readMs);
  const tapped = await page.evaluate(() => performance.now());
  await fight.click();
  await page.waitForFunction(() => window.__matEntry.painted !== null);
  const result = await page.evaluate((tapped) => ({
    paintedMs: Math.round(window.__matEntry.painted - tapped),
    transitionUpdateMs: window.__matEntry.transitions.filter((record) => record.at >= tapped).map((record) => Math.round(record.update ?? -1)),
  }), tapped);
  await context.close();
  return { ...result, errors };
}

const median = (values) => { const sorted = [...values].sort((a, b) => a - b); const middle = sorted.length >> 1; return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2; };

const servers = await Promise.all(OPTIONS.builds.map((dist) => serveDist(dist, { http2: true })));
const bases = servers.map((server) => `${server.origin}${server.base}`);
const browser = await chromium.launch();
const results = Object.fromEntries(OPTIONS.builds.map((dist) => [dist, Object.fromEntries(OPTIONS.desks.map((desk) => [desk, []]))]));
try {
  // Interleaved, so a busy moment on the machine lands on every build alike.
  for (let run = 0; run < OPTIONS.runs; run += 1) for (const desk of OPTIONS.desks) for (const [index, dist] of OPTIONS.builds.entries()) {
    results[dist][desk].push(await tapOnce(browser, bases[index], desk));
  }
} finally {
  await browser.close();
  for (const server of servers) server.close();
}

console.log(`Mat entry, phone profile (CPU 4x${OPTIONS.network ? ", Fast 3G" : ", no network throttling"}), ${OPTIONS.runs} taps per desk, ${OPTIONS.readMs} ms on the desk first`);
for (const [dist, desks] of Object.entries(results)) for (const [desk, taps] of Object.entries(desks)) {
  const painted = taps.map((tap) => tap.paintedMs);
  const errors = [...new Set(taps.flatMap((tap) => tap.errors))];
  console.log(`  ${dist} ${desk}: Fight! painted median ${median(painted)} ms (${painted.join(", ")}); transition updates ${taps.flatMap((tap) => tap.transitionUpdateMs).join(", ") || "none"} ms; ${errors.length ? `console errors: ${errors.join(" | ")}` : "no console error"}`);
}
if (OPTIONS.out) { mkdirSync(dirname(OPTIONS.out), { recursive: true }); writeFileSync(OPTIONS.out, `${JSON.stringify({ options: OPTIONS, results }, null, 2)}\n`); }
