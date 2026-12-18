#!/usr/bin/env node
// Battle performance probe (docs/perf/battle-baseline-2026-12.md): how smooth and how quick the battle mat is, on a
// mid-range phone profile (390x844 at DPR 3, touch, CPU 4x slower, DevTools "Fast 3G") and on a desktop. Seeded, so a
// before/after pair plays the same bout. It serves the build over HTTP/2 with gzip, as GitHub Pages does, unless --base is given.
//
//   node scripts/measure/battle-perf.mjs                         both profiles, one bout each, 10-match memory run on desktop
//   node scripts/measure/battle-perf.mjs --profile phone --memory 0
//   node scripts/measure/battle-perf.mjs --seed 7 --out reports/battle-perf.json
//   node scripts/measure/battle-perf.mjs --think 10000          wait 10 s on Play's setup screen before tapping Start
//   node scripts/measure/battle-perf.mjs --http1                 serve over HTTP/1.1 (the default is HTTP/2 + gzip, as Pages)
//   node scripts/measure/battle-perf.mjs --ab base-dist,head-dist --profile phone --out ab.json
//                                                                the tap and frame checks: base and head interleaved,
//                                                                48 taps and 8 sessions of 20 s of Auto bout a side
//
// What it measures, per profile:
//   - load: first contentful paint, "ready" and time to interactive (ready, pushed past every long task until the main
//     thread is quiet for 1 s) for Home and Play, and for the mat (Start duel tapped -> the face-off's Fight button);
//     JS and CSS gzip bytes each load asked for (from dist/, what GitHub Pages sends);
//   - frames: every requestAnimationFrame gap through a whole Auto bout (attacks, hit reactions, card play, shuffles):
//     p50/p95/p99 frame time, frames over 33 ms (a dropped frame at 60 Hz or worse), frames over 50 ms (jank), and long
//     tasks (count, total and the part over 50 ms);
//   - input: tap to next frame on the hand (pointerdown, then the next frame: the baseline's measure), and tap to the
//     paint that shows the answer (Event Timing, as INP: each interaction's longest event duration), p50/p95/max;
//   - memory: JS heap and DOM nodes after a forced GC, after each of N Auto matches at 4x (desktop by default).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { frameStats, frameVerdict, round, tapStats, tapVerdict } from "../lib/battle-perf-stats.mjs";
import { serveDist } from "./perf-audit.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../..");
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const args = process.argv.slice(2);
const flag = (name, fallback) => { const index = args.indexOf(name); return index >= 0 ? args[index + 1] : fallback; };
const OPTIONS = {
  profiles: flag("--profile", "phone,desktop").split(","),
  seed: Number(flag("--seed", 20261218)),
  memoryMatches: Number(flag("--memory", 10)),
  memoryProfile: flag("--memory-profile", "desktop"),
  /** Ms spent on the setup screen before tapping Start (a player choosing a fighter); 0 taps at once, as the baseline did. */
  thinkMs: Number(flag("--think", 0)),
  dist: flag("--dist", join(ROOT, "dist")),
  base: flag("--base", null),
  /** HTTP/2 over TLS with gzip, as GitHub Pages serves the site (scripts/measure/perf-audit.mjs); --http1 for HTTP/1.1. */
  http2: !args.includes("--http1"),
  out: flag("--out", join(ROOT, "reports/battle-perf.json")),
  /** "base-dist,head-dist": the tap check's interleaved taps instead of the full probe (see measureAB). */
  ab: flag("--ab", null)?.split(","),
  /** Taps each side takes in --ab mode, over sessions of TAPS_PER_SESSION. */
  tapsPerSide: Number(flag("--taps", 48)),
  /** Calibration only: a busy-wait of this many ms in every head tap, to prove the check catches a slower build. */
  slowHeadMs: Number(flag("--slow-head-ms", 0)),
  /** Calibration only: a busy-wait of this many ms in every head frame while frames are recorded. */
  slowHeadFrameMs: Number(flag("--slow-head-frame-ms", 0)),
  /** Calibration only: the same on base, to start the head's cost from a base already on the 33.3 ms step. */
  slowBaseFrameMs: Number(flag("--slow-base-frame-ms", 0)),
  /** Ms of Auto bout each --ab session records frames for, after its taps. */
  frameWindowMs: Number(flag("--frame-window", 20_000)),
};

// DevTools "Fast 3G" (562.5 ms RTT, 1.44 Mbit/s down) and CPU 4x: the same mid phone as scripts/measure/perf-audit.mjs.
const FAST_3G = { offline: false, latency: 562.5, downloadThroughput: (1.6 * 1000 * 1000 / 8) * 0.9, uploadThroughput: (750 * 1000 / 8) * 0.9 };
const PROFILES = {
  phone: { context: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }, cpu: 4, network: FAST_3G },
  desktop: { context: { viewport: { width: 1360, height: 900 }, deviceScaleFactor: 1 }, cpu: 1, network: null },
};
const BOUT_TIMEOUT_MS = 6 * 60_000;
const QUIET_MS = 1000;
const RESULT_TEXT = /Incident Report|K\.O\. Poster/;

// ---------- Serving ----------
/** The build, served the way GitHub Pages serves it: HTTP/2 multiplexes the mat's hundred small chunks on one connection. */
async function serve() {
  const server = await serveDist(OPTIONS.dist, { http2: OPTIONS.http2 });
  return { base: `${server.origin}${server.base}`, stop: () => server.close() };
}

// ---------- In-page instruments (an init script: runs before the app in every document) ----------
function instruments({ seed, storage }) {
  // Seeded Math.random, so a before/after pair deals and plays the same bout.
  let state = seed >>> 0;
  Math.random = () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; };
  try { if (!sessionStorage.getItem("battle-perf-seeded")) { sessionStorage.setItem("battle-perf-seeded", "1"); for (const [key, value] of Object.entries(storage)) localStorage.setItem(key, value); } } catch (error) { console.warn("battle-perf: storage blocked, defaults used", error); }
  const perf = { recording: false, frames: [], longtasks: [], loafs: [], taps: [], interactions: new Map() };
  window.__battlePerf = perf;
  const observe = (type, options, keep) => { try { new PerformanceObserver((list) => { for (const entry of list.getEntries()) keep(entry); }).observe({ type, buffered: true, ...options }); } catch (error) { console.warn(`battle-perf: no ${type} entries in this browser`, error); } };
  observe("longtask", {}, (entry) => perf.longtasks.push({ start: entry.startTime, duration: entry.duration }));
  // Long animation frames: how much of a slow frame was script, and how much style, layout and paint.
  observe("long-animation-frame", {}, (entry) => { if (perf.recording) perf.loafs.push({ duration: entry.duration, blocking: entry.blockingDuration, script: entry.scripts.reduce((sum, script) => sum + script.duration, 0), render: entry.startTime + entry.duration - entry.renderStart, layout: entry.startTime + entry.duration - entry.styleAndLayoutStart }); });
  // A tap's time to the paint that shows its answer, as INP counts it: the longest event of each interaction.
  observe("event", { durationThreshold: 16 }, (entry) => { if (entry.interactionId) perf.interactions.set(entry.interactionId, Math.max(entry.duration, perf.interactions.get(entry.interactionId) ?? 0)); });
  // A tap's time to the frame that shows its answer: pointerdown, then the end of the next frame (rAF, then a task).
  addEventListener("pointerdown", (event) => { const down = event.timeStamp; requestAnimationFrame(() => setTimeout(() => perf.taps.push(performance.now() - down), 0)); }, true);
  let last = 0;
  const tick = (now) => { if (perf.recording && last) perf.frames.push(now - last); last = now; requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
}

async function openPage(browser, profile, storage = {}, { slowTapMs = 0, slowFrameMs = 0 } = {}) {
  const context = await browser.newContext({ ...profile.context, serviceWorkers: "block", ignoreHTTPSErrors: true });
  await context.addInitScript(instruments, { seed: OPTIONS.seed, storage });
  if (slowFrameMs) await context.addInitScript((ms) => { const loop = () => { if (window.__battlePerf?.recording) { const until = performance.now() + ms; while (performance.now() < until) { /* calibration: a slower build's frame */ } } requestAnimationFrame(loop); }; requestAnimationFrame(loop); }, slowFrameMs);
  if (slowTapMs) await context.addInitScript((ms) => addEventListener("pointerdown", () => { const until = performance.now() + ms; while (performance.now() < until) { /* calibration: a slower build's tap */ } }, true), slowTapMs);
  const page = await context.newPage();
  page.setDefaultTimeout(60_000);
  const cdp = await context.newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: profile.cpu });
  if (profile.network) { await cdp.send("Network.enable"); await cdp.send("Network.emulateNetworkConditions", profile.network); }
  return { context, page, cdp };
}

/** The JS and CSS files the page asked for between `from` and `until` (Resource Timing, ms since navigation). */
const assetsRequested = (page, from, until) => page.evaluate(({ from, until }) => performance.getEntriesByType("resource")
  .filter((entry) => entry.startTime >= from && entry.startTime <= until).map((entry) => entry.name.match(/\/assets\/([^/?#]+\.(?:js|css))/)?.[1]).filter(Boolean), { from, until });

function gzipBytes(files) {
  files = new Set(files);
  const size = (file) => { const path = join(OPTIONS.dist, "assets", file); return existsSync(path) ? gzipSync(readFileSync(path), { level: 9 }).length : 0; };
  const sum = (pattern) => [...files].filter((file) => pattern.test(file)).reduce((total, file) => total + size(file), 0);
  return { jsKB: round(sum(/\.js$/) / 1024), cssKB: round(sum(/\.css$/) / 1024), files: files.size };
}

// ---------- Steps ----------
/**
 * A step that may find nothing to do (a sheet already closed itself, a button went away mid-animation, an offer that a
 * returning profile never sees): whether it happened. The probe moves on either way; the bout's own checks catch a stall.
 */
const attempt = (promise) => promise.then(() => true, () => false);

/** Time to interactive: `ready`, pushed past every long task that ends within QUIET_MS of the last one. */
async function interactiveAfter(page, ready) {
  await page.waitForTimeout(QUIET_MS + 200);
  return page.evaluate(({ ready, quiet }) => {
    let tti = ready;
    for (const task of window.__battlePerf.longtasks.filter((entry) => entry.start + entry.duration > ready).sort((a, b) => a.start - b.start)) {
      if (task.start - tti > quiet) break;
      tti = Math.max(tti, task.start + task.duration);
    }
    return tti;
  }, { ready, quiet: QUIET_MS });
}

async function measureLoad(browser, profile, hash, readySelector) {
  const { context, page } = await openPage(browser, profile);
  await page.goto(`${BASE}#${hash}`);
  await page.waitForSelector(readySelector, { state: "visible" });
  const ready = await page.evaluate(() => performance.now());
  const fcp = await page.evaluate(() => performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? null);
  const tti = await interactiveAfter(page, ready);
  const files = await assetsRequested(page, 0, ready);
  await context.close();
  return { fcp: round(fcp, 0), ready: round(ready, 0), tti: round(tti, 0), ...gzipBytes(files) };
}

/**
 * Clears what stands between the probe and the mat: a sheet the mat opens (the scene reveal, a notice) closes with its
 * last enabled button, and a decision a card asks for (the mat's choice sheet) takes its first option. Until none is open.
 */
async function clearDialogs(page, maxMs = 15000) {
  const until = Date.now() + maxMs;
  while (Date.now() < until) {
    const choice = page.locator(".qd-choice__options button:enabled").first();
    const sheet = page.locator("dialog[open] button:enabled").last();
    if (await choice.count()) await attempt(choice.click({ timeout: 3000 }));
    else if (await sheet.count()) await attempt(sheet.click({ timeout: 3000 }));
    else if (!(await page.locator("dialog[open], .qd-choice").count())) return;
    await page.waitForTimeout(500);
  }
}

/** From #play to the mat's face-off: returns the ms from tapping Start duel to the Fight button showing, then quiet. */
async function startMatch(page, base = BASE) {
  await page.goto(`${base}#play`);
  const normally = page.getByRole("button", { name: "Play normally" });
  // The first-match offer (app/learn/tour/guided-tours.tsx) opens on a fresh profile: decline it, as most players do.
  if (await attempt(normally.waitFor({ state: "visible", timeout: 8000 }))) await normally.click();
  // Phones: "Start duel"; the desktop setup: "Open the Quick Duel mat".
  const start = page.getByRole("button", { name: /Start duel|Open the Quick Duel mat/ }).first();
  await start.waitFor({ state: "visible" });
  if (OPTIONS.thinkMs) await page.waitForTimeout(OPTIONS.thinkMs);
  const tapped = await page.evaluate(() => performance.now());
  await start.click();
  await page.getByRole("button", { name: /Fight!/ }).waitFor({ state: "visible" });
  const ready = await page.evaluate(() => performance.now());
  const tti = await interactiveAfter(page, ready);
  const files = await assetsRequested(page, tapped, ready);
  return { readyMs: round(ready - tapped, 0), ttiMs: round(tti - tapped, 0), ...gzipBytes(files) };
}

async function enterMat(page) {
  await page.getByRole("button", { name: /Fight!/ }).click();
  await page.waitForTimeout(1200);
  await clearDialogs(page);
}

/** Taps the playable hand cards and times each tap to the frame that answers it. */
async function measureInput(page, { tapCount = 5, cycle = false } = {}) {
  await page.evaluate(() => { window.__battlePerf.taps.length = 0; window.__battlePerf.interactions.clear(); });
  // The phone hand (.pm-card) and the desktop hand (.qd-hand-card-face); junk cards cannot be played, so they are skipped.
  const cards = page.locator(".pm-card:not(.pm-card--starter), .qd-hand-card-face");
  const count = await cards.count();
  // The probe taps each card once (up to 5); the tap check (--ab) goes round the hand until it has its taps.
  const tapsToTake = cycle ? tapCount : Math.min(tapCount, count);
  // A tap selects a card (or opens its choice); Escape puts it back, so the hand is as it was for the next tap and the bout.
  for (let index = 0; index < tapsToTake; index += 1) {
    await cards.nth(index % count).click({ force: true });
    await page.waitForTimeout(400);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);
  }
  await page.waitForTimeout(500);
  const { taps, interactions } = await page.evaluate(() => ({ taps: window.__battlePerf.taps, interactions: [...window.__battlePerf.interactions.values()] }));
  return { ...tapStats(taps), response: tapStats(interactions), raw: taps, rawResponse: interactions };
}

/**
 * Waits for the result sheet. A scene reveal (a new Location card, at the start or on a Scene Change) waits for a person
 * even under Auto, so it is acknowledged the way a player would, once its button is live.
 */
async function waitForResult(page, started) {
  const result = page.locator("dialog[open]").filter({ hasText: RESULT_TEXT }).first();
  while (!(await result.isVisible())) {
    if (Date.now() - started > BOUT_TIMEOUT_MS) throw new Error("the bout did not reach its result");
    const reveal = page.locator("dialog[open] .scene-reveal-dismiss:enabled");
    if (await reveal.count()) await attempt(reveal.first().click({ timeout: 3000 }));
    await page.waitForTimeout(1000);
  }
}

/** Hands the seat to Auto and records every frame until the result sheet shows. */
async function measureBout(page) {
  await clearDialogs(page);
  await page.getByRole("button", { name: /Auto battle/ }).click();
  await page.getByRole("button", { name: "Start Auto" }).click();
  const started = Date.now();
  await page.evaluate(() => { const perf = window.__battlePerf; perf.frames.length = 0; perf.longtasks.length = 0; perf.loafs.length = 0; perf.recording = true; });
  await waitForResult(page, started);
  const { frames, longtasks, loafs } = await page.evaluate(() => { const perf = window.__battlePerf; perf.recording = false; return { frames: perf.frames, longtasks: perf.longtasks, loafs: perf.loafs }; });
  return { boutSeconds: round((Date.now() - started) / 1000), ...frameStats(frames, longtasks, loafs) };
}

async function heapAfterGc(cdp) {
  await cdp.send("HeapProfiler.collectGarbage");
  const { metrics } = await cdp.send("Performance.getMetrics");
  const metric = (name) => metrics.find((entry) => entry.name === name)?.value ?? null;
  return { heapMB: round(metric("JSHeapUsedSize") / 1048576, 2), nodes: metric("Nodes"), listeners: metric("JSEventListeners") };
}

async function measureMemory(browser, profile, matches) {
  const { context, page, cdp } = await openPage(browser, profile, { "paper-fu:auto-speed": "4" });
  await cdp.send("Performance.enable");
  const samples = [];
  // One document for the whole session, as a player who keeps tapping "New bout": a leak shows as heap that keeps growing.
  let error = null;
  for (let match = 0; match < matches && !error; match += 1) {
    try {
      if (match === 0) await startMatch(page);
      else await page.locator("dialog[open]").getByRole("button", { name: "New bout" }).click();
      await enterMat(page);
      await measureBout(page);
      samples.push({ match: match + 1, ...(await heapAfterGc(cdp)) });
    } catch (failure) {
      // A match that never reaches its result is reported, with a picture, and ends the run; the samples so far stand.
      error = `match ${match + 1}: ${failure.message.split("\n")[0]}`;
      await attempt(page.screenshot({ path: OPTIONS.out.replace(/\.json$/, `-stuck-${match + 1}.png`) }));
    }
  }
  await context.close();
  const first = samples[0], last = samples.at(-1);
  return { samples, error, growthMB: first && last ? round(last.heapMB - first.heapMB, 2) : null, nodeGrowth: first && last ? last.nodes - first.nodes : null };
}

async function measureProfile(browser, name) {
  const profile = PROFILES[name];
  const load = {
    home: await measureLoad(browser, profile, "home", ".view-stage main"),
    play: await measureLoad(browser, profile, "play", ".view-stage main button"),
  };
  const { context, page } = await openPage(browser, profile);
  load.mat = await startMatch(page);
  await enterMat(page);
  const input = await measureInput(page);
  const frames = await measureBout(page);
  await context.close();
  const memory = name === OPTIONS.memoryProfile && OPTIONS.memoryMatches > 0 ? await measureMemory(browser, profile, OPTIONS.memoryMatches) : null;
  return { load, input, frames, memory };
}

// ---------- The tap check's interleaved taps (--ab) ----------
/** Taps one tap-check session takes: a fresh mat, a few taps round the hand, closed (the next session is the other build). */
const TAPS_PER_SESSION = 6;

/** Hands the seat to Auto and records every frame gap for `windowMs` (a scene reveal is acknowledged, as in a bout). */
async function recordFrames(page, windowMs) {
  await clearDialogs(page);
  await page.getByRole("button", { name: /Auto battle/ }).click();
  await page.getByRole("button", { name: "Start Auto" }).click();
  await page.evaluate(() => { const perf = window.__battlePerf; perf.frames.length = 0; perf.recording = true; });
  for (const until = Date.now() + windowMs; Date.now() < until;) {
    const reveal = page.locator("dialog[open] .scene-reveal-dismiss:enabled");
    if (await reveal.count()) await attempt(reveal.first().click({ timeout: 3000 }));
    await page.waitForTimeout(1000);
  }
  return page.evaluate(() => { const perf = window.__battlePerf; perf.recording = false; return perf.frames; });
}

/** One session on a build: a new page, Start duel, the mat, TAPS_PER_SESSION taps, then frameWindowMs of Auto bout.
 * CPU as the profile; no network throttle (a tap's frame never waits on the network, and loading the mat on Fast 3G
 * would only make the job longer). */
async function abSession(browser, profile, base, { slowTapMs = 0, slowFrameMs = 0 } = {}) {
  const { context, page } = await openPage(browser, { ...profile, network: null }, {}, { slowTapMs, slowFrameMs });
  try {
    await startMatch(page, base);
    await enterMat(page);
    const input = await measureInput(page, { tapCount: TAPS_PER_SESSION, cycle: true });
    const frames = OPTIONS.frameWindowMs > 0 ? await recordFrames(page, OPTIONS.frameWindowMs) : [];
    return { taps: input.raw, response: input.rawResponse, frames };
  } finally {
    await context.close();
  }
}

/**
 * Base and head served side by side and tapped in alternating sessions (base-head, then head-base, ...), so the runner's
 * drift over the job falls on both alike, until each side has `tapsPerSide` taps. Same seed, same bout.
 */
async function measureAB(browser, [baseDist, headDist]) {
  const servers = await Promise.all([baseDist, headDist].map((dist) => serveDist(dist, { http2: OPTIONS.http2 })));
  const [base, head] = servers.map((server) => `${server.origin}${server.base}`);
  const sides = { base: { taps: [], response: [], frames: [] }, head: { taps: [], response: [], frames: [] } };
  const profile = PROFILES[OPTIONS.profiles[0]];
  try {
    for (let round = 0; sides.base.taps.length < OPTIONS.tapsPerSide || sides.head.taps.length < OPTIONS.tapsPerSide; round += 1) {
      if (round > OPTIONS.tapsPerSide) throw new Error("the mat gave too few taps to reach the tap check's count");
      const order = round % 2 ? ["head", "base"] : ["base", "head"];
      for (const side of order) {
        const slow = side === "head" ? { slowTapMs: OPTIONS.slowHeadMs, slowFrameMs: OPTIONS.slowHeadFrameMs } : { slowFrameMs: OPTIONS.slowBaseFrameMs };
        const session = await abSession(browser, profile, side === "base" ? base : head, slow);
        sides[side].taps.push(...session.taps);
        sides[side].response.push(...session.response);
        sides[side].frames.push(session.frames);
      }
    }
  } finally {
    servers.forEach((server) => server.close());
  }
  const frames = OPTIONS.frameWindowMs > 0 ? frameVerdict(sides.base.frames, sides.head.frames) : null;
  return { profile: OPTIONS.profiles[0], slowHeadMs: OPTIONS.slowHeadMs, slowHeadFrameMs: OPTIONS.slowHeadFrameMs, ...sides, verdict: tapVerdict(sides.base.taps, sides.head.taps), frames };
}

// ---------- Report ----------
function printReport(results) {
  for (const [name, result] of Object.entries(results)) {
    const { load, input, frames, memory } = result;
    console.log(`\n## ${name}\n`);
    console.log("| Load | FCP ms | Ready ms | TTI ms | JS KB gz | CSS KB gz |\n|---|---:|---:|---:|---:|---:|");
    for (const route of ["home", "play"]) console.log(`| ${route} | ${load[route].fcp} | ${load[route].ready} | ${load[route].tti} | ${load[route].jsKB} | ${load[route].cssKB} |`);
    console.log(`| mat (Start duel → Fight) | - | ${load.mat.readyMs} | ${load.mat.ttiMs} | +${load.mat.jsKB} | +${load.mat.cssKB} |`);
    console.log(`\nFrames over a ${frames.boutSeconds} s Auto bout: ${frames.frames} frames, p50 ${frames.p50} ms, p95 ${frames.p95} ms, p99 ${frames.p99} ms, max ${frames.max} ms; ${frames.over33} over 33 ms, ${frames.over50} over 50 ms, ${frames.droppedFrames} dropped; ${frames.longTasks} long tasks (${frames.longTaskMs} ms, ${frames.blockingMs} ms blocking); ${frames.longFrames} long animation frames (${frames.longFrameMs} ms: script ${frames.scriptMs}, style+layout+paint ${frames.layoutMs}).`);
    console.log(`Tap to next frame on the hand: ${input.taps} taps, p50 ${input.p50} ms, p95 ${input.p95} ms, max ${input.max} ms.`);
    console.log(`Tap to the paint that answers it (Event Timing, as INP): ${input.response.taps} interactions, p50 ${input.response.p50} ms, p95 ${input.response.p95} ms.`);
    if (memory?.error) console.log(`Memory run stopped: ${memory.error}`);
    if (memory) console.log(`Memory over ${memory.samples.length} matches: heap ${memory.samples[0]?.heapMB} → ${memory.samples.at(-1)?.heapMB} MB (${memory.growthMB} MB), DOM nodes ${memory.samples[0]?.nodes} → ${memory.samples.at(-1)?.nodes}.`);
  }
}

if (OPTIONS.ab) {
  const browser = await chromium.launch();
  try {
    const ab = await measureAB(browser, OPTIONS.ab);
    mkdirSync(dirname(OPTIONS.out), { recursive: true });
    writeFileSync(OPTIONS.out, JSON.stringify({ measuredAt: new Date().toISOString(), seed: OPTIONS.seed, ab }, null, 2));
    const { verdict } = ab;
    console.log(`Tap to next frame, interleaved: base ${verdict.taps[0]} taps p50 ${verdict.was} ms, head ${verdict.taps[1]} taps p50 ${verdict.now} ms (${verdict.change}%), one-sided p ${verdict.p}.`);
    if (ab.frames) console.log(`Frames, interleaved: base ${ab.frames.sessions[0]} sessions p95 ${ab.frames.was} ms (mean ${ab.frames.meanWas}), head ${ab.frames.sessions[1]} sessions p95 ${ab.frames.now} ms (mean ${ab.frames.meanNow}): ${ab.frames.change}%, mean ${ab.frames.meanChange}%, Mann-Whitney over sessions p ${ab.frames.p}.`);
    console.log(`Raw taps and frames: ${OPTIONS.out}`);
  } finally {
    await browser.close();
  }
  process.exit(0);
}

const server = OPTIONS.base ? { base: OPTIONS.base, stop: () => {} } : await serve();
const BASE = server.base;
const browser = await chromium.launch();
const results = {};
const save = () => { mkdirSync(dirname(OPTIONS.out), { recursive: true }); writeFileSync(OPTIONS.out, JSON.stringify({ measuredAt: new Date().toISOString(), seed: OPTIONS.seed, profiles: results }, null, 2)); };
try {
  // Saved after each profile, so a long run that fails late keeps what it measured.
  for (const name of OPTIONS.profiles) { results[name] = await measureProfile(browser, name); save(); }
} finally {
  await browser.close();
  server.stop();
}
printReport(results);
console.log(`\nRaw numbers: ${OPTIONS.out}`);
