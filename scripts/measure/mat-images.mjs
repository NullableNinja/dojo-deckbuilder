#!/usr/bin/env node
// Mat image weight on a phone: every image the Quick Duel mat asks for, from tapping Start duel to the first playable
// frame and through the first exchange, on a mid phone (390x844 at DPR 3, touch, CPU 4x slower, Lighthouse "slow 4G":
// 150 ms RTT, 1.6 Mbit/s down). Per image: bytes on the wire, type, priority, when it was asked for and done, decode
// time (from a Chrome trace), and whether it is on screen in the first playable frame; "looks complete" is when the
// last of those on-screen images finished. Seeded, served as GitHub Pages
// serves the build (HTTP/2, gzip), on a cold cache. Report only.
//   node scripts/measure/mat-images.mjs                      writes reports/mat-images.json and prints a summary
//   node scripts/measure/mat-images.mjs --out FILE --seed 7 --dist DIR   (another build, e.g. main's, for a before/after)
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { serveDist } from "./perf-audit.mjs";
import { veteranRecords } from "../lib/phone-budget-veteran.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../..");
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const args = process.argv.slice(2);
const flag = (name, fallback) => { const index = args.indexOf(name); return index >= 0 ? args[index + 1] : fallback; };
const OUT = flag("--out", join(ROOT, "reports/mat-images.json"));
const SEED = Number(flag("--seed", 20261218));
const DIST = flag("--dist", join(ROOT, "dist"));
const SLOW_4G = { offline: false, latency: 150, downloadThroughput: 1.6 * 1000 * 1000 / 8, uploadThroughput: 750 * 1000 / 8 };
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true };
const attempt = (promise) => promise.then(() => true, () => false);
const round = (value, places = 1) => Math.round(value * 10 ** places) / 10 ** places;

/** Seeded Math.random and the veteran save, before the app runs, so a before/after pair plays the same bout. */
function seedPage({ seed, storage }) {
  let state = seed >>> 0;
  Math.random = () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; };
  try { if (!sessionStorage.getItem("mat-images-seeded")) { sessionStorage.setItem("mat-images-seeded", "1"); for (const [key, value] of Object.entries(storage)) localStorage.setItem(key, value); } } catch (error) { console.warn("mat-images: no storage", error); }
}

/** Every image request on the page, from the network's own events, in wall-clock seconds (CDP's `timestamp` is a
 *  monotonic clock; each request's `wallTime` gives the offset, applied to its finish too). */
function recordImages(cdp) {
  const byId = new Map();
  cdp.on("Network.requestWillBeSent", ({ requestId, request, type, timestamp, wallTime, initiator }) => {
    if (type === "Image" || /\.(webp|png|jpe?g|avif|svg|gif)(\?|$)/i.test(request.url)) byId.set(requestId, { url: request.url, type, priority: request.initialPriority, asked: wallTime, offset: wallTime - timestamp, initiator: initiator?.type });
  });
  cdp.on("Network.responseReceived", ({ requestId, response }) => { const entry = byId.get(requestId); if (entry) { entry.mime = response.mimeType; entry.fromCache = response.fromDiskCache || response.fromServiceWorker; } });
  cdp.on("Network.loadingFinished", ({ requestId, timestamp, encodedDataLength }) => { const entry = byId.get(requestId); if (entry) { entry.done = timestamp + entry.offset; entry.bytes = encodedDataLength; } });
  return byId;
}

/** The network clock (CDP seconds) now, by a round trip through the page's own clock. */
async function networkNow(cdp) {
  const { result } = await cdp.send("Runtime.evaluate", { expression: "performance.timeOrigin + performance.now()", returnByValue: true });
  return result.value;
}

/** Images on screen in this frame: <img> elements and CSS backgrounds that intersect the viewport. */
const visibleImages = (page) => page.evaluate(() => {
  const inView = (element) => { const box = element.getBoundingClientRect(); return box.width > 0 && box.height > 0 && box.bottom > 0 && box.top < innerHeight && box.right > 0 && box.left < innerWidth && getComputedStyle(element).visibility !== "hidden"; };
  const urls = new Set();
  for (const image of document.querySelectorAll("img")) if (image.currentSrc && inView(image)) urls.add(image.currentSrc);
  for (const element of document.querySelectorAll(".phone-mat *, .face-off *")) {
    const background = getComputedStyle(element).backgroundImage;
    if (background && background !== "none" && inView(element)) for (const [, url] of background.matchAll(/url\("?([^")]+)"?\)/g)) if (!url.startsWith("data:")) urls.add(new URL(url, location.href).href);
  }
  return [...urls];
});

/** Each <img> on screen: its file's pixels against the device pixels it is drawn at (over 1 = bigger than needed). */
const drawnSizes = (page) => page.evaluate(() => [...document.querySelectorAll("img")].filter((image) => image.currentSrc && image.getBoundingClientRect().width > 0).map((image) => {
  const box = image.getBoundingClientRect();
  const drawn = Math.round(box.width * devicePixelRatio);
  return { file: image.currentSrc.split("/").pop(), natural: [image.naturalWidth, image.naturalHeight], drawnWidth: drawn, oversize: Math.round(image.naturalWidth / Math.max(1, drawn) * 100) / 100 };
}));

/** Answers whatever the mat asks first (a choice sheet, a Scene reveal, an open dialog), as scripts/measure/battle-perf.mjs does. */
async function clearDialogs(page, maxMs = 8000) {
  const until = Date.now() + maxMs;
  while (Date.now() < until) {
    const choice = page.locator(".qd-choice__options button:enabled").first();
    const reveal = page.locator(".scene-reveal-dismiss:visible").first();
    const sheet = page.locator("dialog[open] button:enabled").last();
    if (await choice.count()) await attempt(choice.click({ timeout: 3000 }));
    else if (await reveal.count()) await attempt(reveal.click({ timeout: 3000 }));
    else if (await sheet.count()) await attempt(sheet.click({ timeout: 3000 }));
    else if (!(await page.locator("dialog[open], .qd-choice").count())) return;
    await page.waitForTimeout(400);
  }
}

/** Start duel → face-off → Fight → the mat painted with its hand → the first playable card. Times on the network clock. */
async function toFirstPlayableFrame(page, cdp, base) {
  await page.goto(`${base}#play`);
  const normally = page.getByRole("button", { name: "Play normally" });
  if (await attempt(normally.waitFor({ state: "visible", timeout: 8000 }))) await normally.click();
  const start = page.getByRole("button", { name: /Start duel/ }).first();
  await start.waitFor({ state: "visible", timeout: 60_000 });
  await page.waitForTimeout(1500);
  const marks = { start: await networkNow(cdp) / 1000 };
  await start.click();
  await page.getByRole("button", { name: /Fight!/ }).waitFor({ state: "visible", timeout: 60_000 });
  marks.faceOff = await networkNow(cdp) / 1000;
  await page.getByRole("button", { name: /Fight!/ }).click();
  await page.locator(".phone-mat .pm-fan .pm-card").first().waitFor({ state: "visible", timeout: 60_000 });
  marks.mat = await networkNow(cdp) / 1000;
  const onScreen = await visibleImages(page);
  await clearDialogs(page);
  for (let step = 0; step < 12 && !(await page.locator(".pm-slot.is-playable").count()); step += 1) {
    const go = page.locator(".pm-dock-buttons button:enabled").first();
    if (await go.count()) await attempt(go.click({ timeout: 4000 }));
    await page.waitForTimeout(800);
    await clearDialogs(page, 3000);
  }
  marks.playable = await networkNow(cdp) / 1000;
  return { marks, onScreen };
}

/** Plays the first playable card (tap to stand it, tap to play) and waits for the exchange to settle. */
async function firstExchange(page, cdp) {
  const card = page.locator(".pm-slot.is-playable .pm-card").first();
  if (!(await card.count())) return null;
  await card.click();
  await page.waitForTimeout(400);
  await attempt(page.locator(".pm-stand-card").click({ timeout: 4000 }));
  await page.waitForTimeout(6000);
  await clearDialogs(page, 4000);
  return await networkNow(cdp) / 1000;
}

/**
 * Image decode time per phase, from the trace: "Decode Image" slices, split by the thread they ran on (the renderer's
 * main thread delays a frame; a raster worker does not). The trace clock is CDP's monotonic one, so the marks (wall
 * clock) are shifted by the network's offset. A decode slice names no URL, so this is per phase, not per image.
 */
function decodeTotals(trace, marks, offset, exchangeEnd) {
  const events = JSON.parse(trace.toString()).traceEvents ?? [];
  const threads = new Map(events.filter((event) => event.ph === "M" && event.name === "thread_name").map((event) => [`${event.pid}:${event.tid}`, event.args.name]));
  const toTrace = (wall) => (wall - offset) * 1e6;
  const bounds = [["to face-off", marks.start, marks.faceOff], ["face-off to mat", marks.faceOff, marks.mat], ["first exchange", marks.playable, exchangeEnd ?? marks.playable]];
  const totals = {};
  for (const event of events) {
    if (event.name !== "Decode Image" || event.ph !== "X") continue;
    const thread = /CrRendererMain/.test(threads.get(`${event.pid}:${event.tid}`) ?? "") ? "main" : "worker";
    const phase = bounds.find(([, from, to]) => event.ts >= toTrace(from) && event.ts < toTrace(to))?.[0];
    if (!phase) continue;
    const key = `${phase} · ${thread}`;
    totals[key] = round((totals[key] ?? 0) + event.dur / 1000);
  }
  return totals;
}

/** One row per image, with its phase: before the face-off, the face-off, the mat's first frame, or the first exchange. */
function rows(images, marks, exchangeEnd, onScreen) {
  const phase = (asked) => asked < marks.faceOff ? "to face-off" : asked < marks.mat ? "face-off to mat" : asked < marks.playable ? "mat to playable" : exchangeEnd && asked <= exchangeEnd ? "first exchange" : "later";
  return [...images.values()].filter((image) => image.asked >= marks.start).map((image) => ({
    file: image.url.split("/").pop().split("?")[0], kind: kindOf(image.url), phase: phase(image.asked), bytes: image.bytes ?? null, mime: image.mime, priority: image.priority,
    askedMs: round((image.asked - marks.start) * 1000, 0), doneMs: image.done ? round((image.done - marks.start) * 1000, 0) : null,
    onScreenAtMat: onScreen.includes(image.url), url: image.url,
  }));
}

/** What an image is, by where the build put it and its name. */
function kindOf(url) {
  if (/\.half\.webp/.test(url)) return "sprite (half twin)";
  if (/\d{2}-[a-z-]+-[\w-]+\.(webp|png)/.test(url)) return "sprite";
  if (/portrait|\/fighters\//.test(url)) return "portrait";
  if (/ddb-[a-z]+-/.test(url)) return "card art";
  if (/backdrop|location|scene/.test(url)) return "background";
  if (/fx|burst|spark/.test(url)) return "fx";
  return "other";
}

function summarize(list, marks, exchangeEnd) {
  const group = (filter) => { const chosen = list.filter(filter); return { count: chosen.length, kb: round(chosen.reduce((sum, row) => sum + (row.bytes ?? 0), 0) / 1024) }; };
  const byKind = {};
  for (const row of list) byKind[`${row.phase} · ${row.kind}`] = group((other) => other.phase === row.phase && other.kind === row.kind);
  return {
    timesMs: { faceOff: round((marks.faceOff - marks.start) * 1000, 0), mat: round((marks.mat - marks.start) * 1000, 0), looksComplete: Math.max(...list.filter((row) => row.onScreenAtMat && row.doneMs !== null).map((row) => row.doneMs)), playable: round((marks.playable - marks.start) * 1000, 0), exchangeEnd: exchangeEnd ? round((exchangeEnd - marks.start) * 1000, 0) : null },
    toPlayable: group((row) => row.phase !== "first exchange" && row.phase !== "later"),
    offScreenBeforePlayable: group((row) => row.phase !== "first exchange" && row.phase !== "later" && !row.onScreenAtMat),
    firstExchange: group((row) => row.phase === "first exchange"),
    duplicates: Object.entries(list.reduce((seen, row) => ({ ...seen, [row.url]: (seen[row.url] ?? 0) + 1 }), {})).filter(([, count]) => count > 1).map(([url, count]) => ({ file: url.split("/").pop(), count })),
    byKind,
  };
}

async function main() {
  const server = await serveDist(DIST, { http2: true });
  const base = `${server.origin}${server.base}`;
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ ...PHONE, serviceWorkers: "block", ignoreHTTPSErrors: true });
    await context.addInitScript(seedPage, { seed: SEED, storage: veteranRecords() });
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    await cdp.send("Network.enable");
    await cdp.send("Network.setCacheDisabled", { cacheDisabled: false });
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    await cdp.send("Network.emulateNetworkConditions", SLOW_4G);
    const images = recordImages(cdp);
    await browser.startTracing(page, { categories: ["devtools.timeline", "disabled-by-default-devtools.timeline"] });
    const { marks, onScreen } = await toFirstPlayableFrame(page, cdp, base);
    const exchangeEnd = await firstExchange(page, cdp);
    const trace = await browser.stopTracing();
    const sizes = await drawnSizes(page);
    const offset = [...images.values()].find((image) => image.offset !== undefined)?.offset ?? 0;
    const list = rows(images, marks, exchangeEnd, onScreen);
    const report = { profile: "390x844 DPR 3, CPU 4x, slow 4G (150 ms, 1.6 Mbit/s)", seed: SEED, summary: { ...summarize(list, marks, exchangeEnd), decodeMs: decodeTotals(trace, marks, offset, exchangeEnd) }, drawnSizes: sizes, images: list.sort((a, b) => a.askedMs - b.askedMs) };
    mkdirSync(dirname(OUT), { recursive: true });
    writeFileSync(OUT, `${JSON.stringify(report, null, 2)}\n`);
    console.log(JSON.stringify(report.summary, null, 2));
  } finally {
    await browser.close();
    server.close();
  }
}

await main();
