#!/usr/bin/env node
// App-wide load audit (docs/performance-audit.md). Builds the site (or reuses a build), serves it the way GitHub Pages
// does (gzip for text files, no-cache revalidation), then opens each main route cold in Chromium on a mid phone
// (390 x 844, DPR 3, touch, CPU 4x slower, DevTools "Fast 3G") and reports what it downloaded and how long it took to
// become usable.
//
//   npm run perf:audit                                   build to a temp folder, 3 runs per route, print the table
//   npm run perf:audit -- --dist dist --no-build --runs 1 --out /tmp/perf.json
//   npm run perf:audit -- --routes home,cards            only some routes
//   npm run perf:audit -- --http1                        HTTP/1.1 (default: HTTP/2 over TLS, as GitHub Pages serves it)
//   npm run perf:audit -- --new-player                   an empty browser (default: a veteran's career, every mode open)
//
// Numbers per route (median of the runs):
//   - JS / CSS / JSON requested before the route was ready, raw and gzip (gzip = what Pages sends);
//   - first contentful paint; "ready" = the route's page is on screen with content (no loading card);
//   - first in-view hit-testable action (if offered), and compressed bytes delivered through that moment;
//   - time to interactive = ready, pushed past every long task until the main thread has been quiet for 1 s;
//   - total blocking time (the part of each long task over 50 ms) up to time to interactive.
// Service workers are blocked so a first visit is one load (the worker would otherwise take over mid-measure).
import { execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { createSecureServer } from "node:http2";
import { createRequire } from "node:module";
import { existsSync, mkdtempSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { builtBase } from "../lib/pages-base.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../..");
const require = createRequire(import.meta.url);

export const ROUTES = [
  { key: "home", label: "Home", hash: "#home" },
  { key: "story", label: "Story", hash: "#campaigns/story" },
  { key: "play", label: "Play (Quick Duel)", hash: "#play" },
  { key: "cards", label: "Cards", hash: "#cards" },
  { key: "collection", label: "Collection", hash: "#collection" },
  { key: "forge", label: "Forge", hash: "#forge" },
  { key: "ladder", label: "Ladder", hash: "#ladder" },
  { key: "settings", label: "Settings", hash: "#settings" },
];

// DevTools "Fast 3G": 562.5 ms RTT, 1.44 Mbit/s down, 675 kbit/s up. CPU 4x: a mid phone.
const FAST_3G = { offline: false, latency: 562.5, downloadThroughput: (1.6 * 1000 * 1000 / 8) * 0.9, uploadThroughput: (750 * 1000 / 8) * 0.9 };
const CPU_SLOWDOWN = 4;
const QUIET_MS = 1000;
const READY_TIMEOUT = 60_000;

function parseArgs(argv) {
  const opts = { runs: 3, build: true, dist: null, out: null, routes: null, quiet: false, profile: "veteran", http2: true };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    const value = () => argv[++index];
    if (arg === "--runs") opts.runs = Math.max(1, Number(value()) || 3);
    else if (arg === "--no-build") opts.build = false;
    else if (arg === "--dist") opts.dist = value();
    else if (arg === "--out") opts.out = value();
    else if (arg === "--routes") opts.routes = value().split(",");
    else if (arg === "--quiet") opts.quiet = true;
    else if (arg === "--new-player") opts.profile = "new";
    else if (arg === "--http1") opts.http2 = false;
    else throw new Error(`Unknown option ${arg}`);
  }
  return opts;
}

export function loadPlaywright() {
  try { return require("playwright"); } catch { /* not local: use the global install */ }
  const globalRoot = execFileSync("npm", ["root", "-g"], { encoding: "utf8" }).trim();
  return require(join(globalRoot, "playwright"));
}

// ---------- A Pages-like static server ----------

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".webmanifest": "application/manifest+json", ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".mp3": "audio/mpeg", ".ogg": "audio/ogg", ".woff2": "font/woff2" };
const COMPRESSIBLE = new Set([".html", ".js", ".css", ".json", ".svg", ".webmanifest"]);

export function fileSizes(path) {
  const body = readFileSync(path);
  return { raw: body.length, gzip: COMPRESSIBLE.has(extname(path)) ? gzipSync(body, { level: 9 }).length : body.length };
}

/** A throwaway self-signed certificate for 127.0.0.1 (browsers speak HTTP/2 only over TLS). */
function localCertificate() {
  const folder = mkdtempSync(join(tmpdir(), "perf-audit-tls-"));
  const key = join(folder, "key.pem"), cert = join(folder, "cert.pem");
  execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", key, "-out", cert, "-days", "1", "-subj", "/CN=127.0.0.1"], { stdio: "ignore" });
  return { key: readFileSync(key), cert: readFileSync(cert) };
}

/**
 * Serve a build under the Pages path. `http2: true` serves HTTP/2 over TLS, as GitHub Pages does: every file of a page
 * shares one connection, so a page of many small chunks is not held to HTTP/1.1's six connections. The server's
 * `origin` property is its address.
 */
/** The base path the site in `dist` was built for (scripts/lib/pages-base.mjs), e.g. "/dojo-deckbuilder/". */
export const distBase = (dist) => builtBase(readFileSync(join(dist, "index.html"), "utf8"));

/** Serves `dist` under the base it was built for; the server's `base` says which, `origin` where. */
export function serveDist(dist, { http2 = false } = {}) {
  const BASE = distBase(dist);
  const cache = new Map();
  const handler = (request, response) => {
    const url = new URL(request.url, "http://localhost");
    if (!url.pathname.startsWith(BASE)) { response.writeHead(404).end(); return; }
    let path = normalize(join(dist, decodeURIComponent(url.pathname.slice(BASE.length))));
    if (!path.startsWith(normalize(dist))) { response.writeHead(403).end(); return; }
    if (existsSync(path) && statSync(path).isDirectory()) path = join(path, "index.html");
    if (!existsSync(path)) { response.writeHead(404).end(); return; }
    const ext = extname(path);
    const gzip = COMPRESSIBLE.has(ext) && /\bgzip\b/.test(request.headers["accept-encoding"] ?? "");
    const key = `${path}:${gzip}`;
    if (!cache.has(key)) cache.set(key, gzip ? gzipSync(readFileSync(path), { level: 9 }) : readFileSync(path));
    const headers = { "content-type": TYPES[ext] ?? "application/octet-stream", "cache-control": "no-cache" };
    if (gzip) headers["content-encoding"] = "gzip";
    response.writeHead(200, headers).end(cache.get(key));
  };
  const server = http2 ? createSecureServer({ ...localCertificate(), allowHTTP1: true }, handler) : createServer(handler);
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => { server.origin = `${http2 ? "https" : "http"}://127.0.0.1:${server.address().port}`; server.base = BASE; resolve(server); }));
}

// ---------- In-page instrumentation ----------

const INSTRUMENT = () => {
  const perf = { longtasks: [], fcp: 0, ready: 0, firstAction: null };
  window.__perf = perf;
  try { new PerformanceObserver((list) => list.getEntries().forEach((entry) => perf.longtasks.push({ start: entry.startTime, end: entry.startTime + entry.duration }))).observe({ type: "longtask", buffered: true }); } catch { /* unsupported */ }
  try { new PerformanceObserver((list) => list.getEntries().forEach((entry) => { if (entry.name === "first-contentful-paint") perf.fcp = entry.startTime; })).observe({ type: "paint", buffered: true }); } catch { /* unsupported */ }
  // Ready: the route's page is on screen with words in it and no loading card ("Unfolding the mat…").
  const check = () => {
    const stage = document.querySelector(".view-stage");
    if (!stage || stage.querySelector(".mat-loading")) return false;
    if (perf.firstAction === null) {
      const controls = stage.querySelectorAll("button:not(:disabled), a[href], select:not(:disabled), summary");
      for (const control of controls) {
        if (control.closest('[inert], [aria-hidden="true"], [aria-disabled="true"]')) continue;
        const rect = control.getBoundingClientRect();
        const x = (Math.max(0, rect.left) + Math.min(innerWidth, rect.right)) / 2;
        const y = (Math.max(0, rect.top) + Math.min(innerHeight, rect.bottom)) / 2;
        if (x > 0 && x < innerWidth && y > 0 && y < innerHeight && control.contains(document.elementFromPoint(x, y))) {
          perf.firstAction = performance.now();
          break;
        }
      }
    }
    return (stage.textContent ?? "").trim().length > 40;
  };
  const timer = setInterval(() => {
    if (check() && !perf.ready) perf.ready = performance.now();
    if ((perf.ready && perf.firstAction !== null) || performance.now() > 60_000) clearInterval(timer);
  }, 25);
};

function timeToInteractive(ready, longtasks) {
  let tti = ready;
  for (const task of [...longtasks].sort((a, b) => a.start - b.start)) {
    if (task.start < tti + QUIET_MS) tti = Math.max(tti, task.end);
  }
  return tti;
}

/** The veteran's career (scripts/probes/perf-veteran-save.mjs), so every mode is open: the owner's own situation. Its
 *  past Daily days are the five before `at`: pass the clock the page is frozen at (a page on the real clock, now). */
/** Every record a save writes: the career, then its other records (Orientation, Daily results) when it carries them. */
export const saveEntries = (save) => (save ? [{ key: save.key, value: save.value }, ...(save.more ?? [])] : []);

export function veteranSave(at = new Date()) {
  const when = new Date(at);
  // The page's own local time, as written (page.clock.setFixedTime reads "2026-12-26T10:00:00" as local too).
  const local = new Date(when.getTime() - when.getTimezoneOffset() * 60_000).toISOString().slice(0, 19);
  return JSON.parse(execFileSync(process.execPath, ["--experimental-strip-types", "--no-warnings", join(ROOT, "scripts/probes/perf-veteran-save.mjs"), "--at", local], { cwd: ROOT, encoding: "utf8" }));
}

async function measureRoute(browser, origin, route, dist, save) {
  const BASE = distBase(dist);
  const context = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, serviceWorkers: "block", colorScheme: "light", userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1" });
  await context.addInitScript(INSTRUMENT);
  if (save) await context.addInitScript((entries) => { try { for (const { key, value } of entries) if (!localStorage.getItem(key)) localStorage.setItem(key, value); } catch { /* blocked */ } }, saveEntries(save));
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", FAST_3G);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: CPU_SLOWDOWN });
  const errors = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
  const requests = [];
  page.on("requestfinished", (request) => {
    const url = new URL(request.url());
    if (!url.pathname.startsWith(BASE)) return;
    const relative = decodeURIComponent(url.pathname.slice(BASE.length)) || "index.html";
    const file = join(dist, relative);
    if (!existsSync(file) || statSync(file).isDirectory()) return;
    requests.push({ file: relative, at: request.timing().responseEnd, wall: Date.now(), ...fileSizes(file) });
  });
  const started = Date.now();
  await page.goto(`${origin}${BASE}${route.hash}`, { waitUntil: "commit" });
  await page.waitForFunction(() => window.__perf?.ready > 0, null, { timeout: READY_TIMEOUT, polling: 100 });
  // Wait for a quiet main thread, then read the numbers.
  for (;;) {
    const { ready, longtasks, now } = await page.evaluate(() => ({ ...window.__perf, now: performance.now() }));
    const tti = timeToInteractive(ready, longtasks);
    if (now - tti > QUIET_MS + 200 || now > READY_TIMEOUT) break;
    await page.waitForTimeout(250);
  }
  const perf = await page.evaluate(() => window.__perf);
  const tti = timeToInteractive(perf.ready, perf.longtasks);
  const tbt = perf.longtasks.filter((task) => task.start < tti).reduce((sum, task) => sum + Math.max(0, task.end - task.start - 50), 0);
  const readyWall = started + perf.ready;
  const beforeReady = requests.filter((request) => request.wall <= readyWall + 50);
  await context.close();
  const sum = (list, ext, key) => list.filter((request) => request.file.endsWith(ext)).reduce((total, request) => total + request[key], 0);
  return {
    fcp: perf.fcp, ready: perf.ready, tti, tbt, longtasks: perf.longtasks.length,
    firstAction: perf.firstAction,
    firstActionBytes: perf.firstAction === null ? null : requests.filter((request) => request.wall <= started + perf.firstAction + 50).reduce((total, request) => total + request.gzip, 0),
    js: { raw: sum(beforeReady, ".js", "raw"), gzip: sum(beforeReady, ".js", "gzip"), files: beforeReady.filter((request) => request.file.endsWith(".js")).length },
    css: { raw: sum(beforeReady, ".css", "raw"), gzip: sum(beforeReady, ".css", "gzip") },
    jsTotal: { raw: sum(requests, ".js", "raw"), gzip: sum(requests, ".js", "gzip") },
    files: beforeReady.filter((request) => /\.(js|css|json)$/.test(request.file)).map(({ file, raw, gzip }) => ({ file, raw, gzip })),
    errors,
  };
}

const median = (values) => { const sorted = [...values].sort((a, b) => a - b); return sorted[Math.floor(sorted.length / 2)]; };
const kb = (bytes) => `${(bytes / 1024).toFixed(1)} KB`;
const ms = (value) => `${Math.round(value).toLocaleString("en-US")} ms`;

export function markdownTable(results) {
  const lines = [
    "| Route | JS to ready (gzip) | JS to ready (raw) | JS files | CSS (gzip) | First paint | First action | Bytes to action | Ready | Interactive | Blocking |",
    "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
  ];
  for (const { label, summary } of results) {
    const action = summary.firstAction == null ? "—" : ms(summary.firstAction);
    const actionBytes = summary.firstActionBytes == null ? "—" : kb(summary.firstActionBytes);
    lines.push(`| ${label} | ${kb(summary.js.gzip)} | ${kb(summary.js.raw)} | ${summary.js.files} | ${kb(summary.css.gzip)} | ${ms(summary.fcp)} | ${action} | ${actionBytes} | ${ms(summary.ready)} | **${ms(summary.tti)}** | ${ms(summary.tbt)} |`);
  }
  return lines.join("\n");
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const dist = opts.dist ?? mkdtempSync(join(tmpdir(), "perf-audit-"));
  if (opts.build || !existsSync(join(dist, "index.html"))) {
    execFileSync("npx", ["vite", "build", "--outDir", dist, "--emptyOutDir"], { cwd: ROOT, stdio: opts.quiet ? "ignore" : ["ignore", "ignore", "inherit"] });
  }
  const server = await serveDist(dist, { http2: opts.http2 });
  const origin = server.origin;
  const { chromium } = loadPlaywright();
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH });
  const save = opts.profile === "veteran" ? veteranSave() : null;
  const results = [];
  try {
    for (const route of ROUTES.filter((entry) => !opts.routes || opts.routes.includes(entry.key))) {
      const runs = [];
      for (let run = 0; run < opts.runs; run += 1) runs.push(await measureRoute(browser, origin, route, dist, save));
      const pick = (read) => median(runs.map(read));
      const summary = {
        fcp: pick((run) => run.fcp), ready: pick((run) => run.ready), tti: pick((run) => run.tti), tbt: pick((run) => run.tbt),
        firstAction: median(runs.map((run) => run.firstAction).filter((value) => value !== null)) ?? null,
        firstActionBytes: median(runs.map((run) => run.firstActionBytes).filter((value) => value !== null)) ?? null,
        js: { raw: pick((run) => run.js.raw), gzip: pick((run) => run.js.gzip), files: pick((run) => run.js.files) },
        css: { raw: pick((run) => run.css.raw), gzip: pick((run) => run.css.gzip) },
      };
      results.push({ ...route, summary, runs });
      if (!opts.quiet) console.error(`${route.label}: ready ${ms(summary.ready)}, interactive ${ms(summary.tti)}, JS ${kb(summary.js.gzip)} gzip${runs.some((run) => run.errors.length) ? ` (errors: ${runs.flatMap((run) => run.errors).slice(0, 3).join(" | ")})` : ""}`);
    }
  } finally {
    await browser.close();
    server.close();
  }
  console.log(markdownTable(results));
  const out = opts.out ?? join(tmpdir(), `perf-audit-${new Date().toISOString().slice(0, 10)}.json`);
  writeFileSync(out, JSON.stringify({ when: new Date().toISOString(), profile: { viewport: "390x844 DPR 3", cpu: `${CPU_SLOWDOWN}x`, network: "Fast 3G", protocol: opts.http2 ? "h2" : "http/1.1" }, results }, null, 2));
  console.error(`Raw numbers: ${out}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main().catch((error) => { console.error(error); process.exit(1); });
