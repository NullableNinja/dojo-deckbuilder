#!/usr/bin/env node
// Story Mode performance harness (docs/story-mode-v2-performance.md). Measures today's Story Mode in numbers so the v2
// overhaul can be proved faster with the same script: build once, serve it with `vite preview`, then drive Chromium
// (Playwright) on a phone profile (iPhone 13 viewport and touch, CPU throttled 4x through CDP, DevTools "Fast 3G")
// through a seeded player journey and a seeded mid-run board load, five times, and report the median of each number.
//
//   npm run measure:story                        build, serve on a free port in 4800-4899, 5 runs, print the table
//   npm run measure:story -- --runs 3 --no-build --dist /tmp/story-dist --out /tmp/story-perf.json --verbose
//   npm run measure:story -- --base http://localhost:4800/dojo-deckbuilder/   (an already running server)
//
// Seeded profile: an init script replaces Math.random with a fixed LCG (seed 7) before any app code runs, and re-seeds
// it before every scripted tap, so the run's seed, its board and every bot choice repeat run to run. Service workers
// are blocked (a first visit would otherwise reload once when the worker takes control).
//
// The journey follows one scripted path (the quickest a player can take): skip every scene, the first option of every
// sheet (a level-up's Take), Roll and keep the first die, and "Fight it myself" for every bout. Bouts on the mat are
// rigged for the harness only: the launch request (sessionStorage) is rewritten so the opponent starts at 1 HP and the
// player has a Baseball Bat equipped, so one scripted attack wins the bout and the way back to the board can be timed.
// The rules, the board and the story are not touched. Since Story Mode v2 (M1.5) the journey walks the Saga: the
// chapter picker, the chapter board and its sheets; the v1 numbers stay in docs/story-mode-v2-performance.md.
//
// Everything that knows Story Mode's markup lives in UI below. When v2 changes the screens, update UI (and only UI)
// so the same journey and the same numbers are taken from the new interface.
import { spawn, execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { mkdtempSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "node:net";
import { gzipSync } from "node:zlib";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../..");
const require = createRequire(import.meta.url);

// ---------- Options ----------

function parseArgs(argv) {
  const opts = { runs: 5, build: true, dist: null, out: null, base: null, verbose: false, walkSpaces: 12 };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    const value = () => argv[++index];
    if (arg === "--runs") opts.runs = Math.max(1, Number(value()) || 5);
    else if (arg === "--no-build") opts.build = false;
    else if (arg === "--dist") opts.dist = value();
    else if (arg === "--out") opts.out = value();
    else if (arg === "--base") opts.base = value();
    else if (arg === "--walk") opts.walkSpaces = Math.max(1, Number(value()) || 12);
    else if (arg === "--verbose") opts.verbose = true;
    else if (arg === "--help" || arg === "-h") { console.log(readUsage()); process.exit(0); }
    else throw new Error(`Unknown option ${arg}`);
  }
  return opts;
}
const readUsage = () => "node scripts/story/measure-story-mode.mjs [--runs 5] [--no-build] [--dist DIR] [--out FILE.json] [--base URL] [--walk 12] [--verbose]";

function loadPlaywright() {
  try { return require("playwright"); } catch { /* not local: try the global install */ }
  const globalRoot = execFileSync("npm", ["root", "-g"], { encoding: "utf8" }).trim();
  return require(join(globalRoot, "playwright"));
}

// ---------- The profile ----------

const PHONE = "iPhone 13";
const CPU_SLOWDOWN = 4;
// Chrome DevTools' "Fast 3G" preset: 562.5 ms RTT, 1.44 Mbit/s down, 675 kbit/s up.
const FAST_3G = { offline: false, latency: 562.5, downloadThroughput: (1.6 * 1000 * 1000 / 8) * 0.9, uploadThroughput: (750 * 1000 / 8) * 0.9 };
const SEED = 7;
const STEP_TIMEOUT = 20_000;

// ---------- Story Mode's markup (v1). v2: change this block only. ----------

const UI = {
  /** Story Mode's home (the Saga's arc and chapter picker) and the chapter board of the run in progress. */
  homeHash: "#campaigns/story",
  boardHash: "#campaigns/story/board",
  homeReady: ".saga-arcs",
  /** The tap on the picker that starts (or continues) a chapter; it opens the board directly. */
  begin: /^(Play|Continue|Replay) chapter/,
  startRun: null,
  /** The board, and the screen around it (run strip, board, dice dock): its buttons are the board's next actions. */
  board: ".saga-board",
  stage: ".saga-screen",
  /** The board's next action, when no sheet or scene is in the way. */
  boardAction: ".saga-roll:enabled, .saga-keep-main:enabled",
  spaceButtons: ".saga-space button",
  /** Sheets over the board (events, level-ups, crossroads, the bout card) and the scene player. */
  sheet: "dialog.saga-sheet[open]",
  sheetOption: ".saga-option:enabled",
  levelUpTake: /^Take/,
  scene: ".saga-stage",
  sceneSkip: /^Skip/,
  /** The bout card's way onto the mat. */
  bout: /^Fight it myself/,
  /** The run strip's chapter menu (the v2 run panel) and its way back. v2 has no Deck drawer yet. */
  runPanelOpen: "Chapter menu",
  runPanelClose: /^Back to the board/,
  deckDrawer: null,
  drawerClose: "Close details",
  /** Other pop-ups (the bout reel, the mat's dialogs): the quickest way through each. */
  dialog: "[role=dialog], [role=alertdialog], dialog[open]",
  dialogFastest: [/^Skip/, /^Got it/, /^See the result/, /^Continue/, /^Next/],
  /** The mat: the hand and the first moment the player can act. */
  matHand: ".pm-fan .pm-card",
  matDecision: ".pm-dock-buttons button",
  matPhaseButton: /^Start attacking/,
  /** A decision on the opponent's turn: the quickest answer, so the rigged bout reaches the player's own turn. */
  matReaction: /^(Take the hit|No reaction|Pass|Skip)/,
  matAttackCard: ".pm-slot.is-playable .pm-card.pm-card--attack:not([aria-label*=', Any,'])",
  matDeclare: /^Declare Attack/,
  /** After the win, the way back to the board. */
  backToBoard: /^Back to the (Story Mode )?board/,
  /** The save: the Saga's localStorage key. */
  saveKey: /story-saga/,
  /** Spaces the run has moved to, read from the save (the seconds-per-space denominator): one per die kept. */
  resolvedSpaces: (save) => (save?.run?.actions ?? []).filter((action) => action.type === "keep").length,
};

// ---------- In-page instrumentation (an init script; runs before the app) ----------

const INSTRUMENT = ({ seed, ui }) => {
  // Seeded profile: the same Math.random sequence every run.
  // Re-seeded before every scripted tap (window.__reseed), so sounds or timers that draw numbers between taps cannot
  // shift what a tap deals.
  let state = seed >>> 0;
  Math.random = () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state / 4294967296; };
  window.__reseed = (next) => { state = next >>> 0; };

  // Harness-only rig: a bout starts with the opponent at 1 HP and a Baseball Bat on the player (see the header).
  const setItem = Storage.prototype.setItem;
  Storage.prototype.setItem = function patched(key, value) {
    if (key === "paper-fu:paper-fu-launch-v1") {
      try {
        const request = JSON.parse(value);
        const seats = request.position?.seats ? [...request.position.seats] : [];
        seats[0] = { ...(seats[0] ?? {}), equipment: [...(seats[0]?.equipment ?? []), "DDB-WPN-CORE-001"] };
        seats[1] = { ...(seats[1] ?? {}), hp: 1 };
        request.position = { ...(request.position ?? {}), seats };
        value = JSON.stringify(request);
      } catch { /* not JSON: leave it */ }
    }
    return setItem.call(this, key, value);
  };

  const perf = { longtasks: [], events: [], lcp: 0 };
  window.__perf = perf;
  const observe = (type, onEntry, extra = {}) => { try { new PerformanceObserver((list) => list.getEntries().forEach(onEntry)).observe({ type, buffered: true, ...extra }); } catch { /* unsupported */ } };
  observe("longtask", (entry) => perf.longtasks.push({ start: entry.startTime, duration: entry.duration }));
  observe("event", (entry) => perf.events.push({ name: entry.name, start: entry.startTime, duration: entry.duration, id: entry.interactionId ?? 0 }), { durationThreshold: 16 });
  observe("largest-contentful-paint", (entry) => { perf.lcp = entry.startTime; });

  // Frames: rAF timestamps between start() and stop().
  let frames = null;
  const tick = (time) => { if (!frames) return; frames.push(time); requestAnimationFrame(tick); };
  window.__frames = {
    start() { frames = []; requestAnimationFrame(tick); },
    stop() { const list = frames ?? []; frames = null; return list; },
  };

  // Tap to visible response: the first pointerdown/click/keydown after arm(), then the first DOM change after it, then
  // the next frame. Works on any markup.
  const probe = { t0: null, t1: null, armed: false, observer: null };
  window.__probe = {
    arm() {
      probe.t0 = null; probe.t1 = null; probe.armed = true;
      probe.observer?.disconnect();
      probe.observer = new MutationObserver(() => {
        if (probe.t0 === null || probe.t1 !== null) return;
        probe.t1 = -1;
        requestAnimationFrame(() => { probe.t1 = performance.now(); probe.observer?.disconnect(); });
      });
      probe.observer.observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });
    },
    result() { return { t0: probe.t0, t1: probe.t1 > 0 ? probe.t1 : null }; },
  };
  const onInput = (event) => { if (probe.armed && probe.t0 === null) { probe.t0 = event.timeStamp; probe.armed = false; } };
  for (const type of ["pointerdown", "click", "keydown"]) addEventListener(type, onInput, { capture: true });

  // Where the journey stands: a signature that changes when the screen does, and whether a finite animation runs.
  const visible = (element) => { const rect = element.getBoundingClientRect(); return rect.width > 0 && rect.height > 0; };
  const buttons = (root) => [...root.querySelectorAll("button")].filter((button) => visible(button) && !button.disabled).map((button) => button.textContent.trim()).join("|");
  window.__sm = {
    dialog() { return [...document.querySelectorAll(ui.dialog)].filter(visible).pop() ?? null; },
    signature() {
      const dialog = window.__sm.dialog();
      const stage = document.querySelector(ui.stage);
      const turn = document.querySelector(".pm-turn");
      const step = document.querySelector(".pm-steps [aria-current]")?.textContent ?? "";
      const mat = turn ? buttons(document.querySelector("main") ?? document.body) : "";
      const pressed = document.querySelectorAll(".pm-card[aria-pressed=true]").length;
      const result = document.querySelectorAll("main button").length;
      return [location.hash, dialog ? `D:${dialog.getAttribute("aria-label") ?? ""}:${dialog.textContent.slice(0, 400)}:${buttons(dialog)}` : "",
        stage ? `S:${stage.textContent.slice(0, 400)}:${buttons(stage)}` : "", turn ? `T:${turn.textContent}:${step}:${pressed}:${result}:${mat}` : ""].join("#");
    },
    busy() {
      return document.getAnimations().some((animation) => {
        if (animation.playState !== "running") return false;
        const end = animation.effect?.getComputedTiming?.().endTime;
        return Number.isFinite(end);
      });
    },
  };
};

// ---------- Helpers ----------

const median = (values) => {
  const list = values.filter((value) => typeof value === "number" && Number.isFinite(value)).sort((a, b) => a - b);
  if (!list.length) return null;
  const middle = Math.floor(list.length / 2);
  return list.length % 2 ? list[middle] : (list[middle - 1] + list[middle]) / 2;
};
const sum = (values) => values.reduce((total, value) => total + value, 0);
const blocking = (tasks) => sum(tasks.map((task) => Math.max(0, task.duration - 50)));
const log = (opts, ...args) => { if (opts.verbose) console.error(...args); };

/** Frames recorded by window.__frames: frame rate, dropped frames (each missed 16.7 ms vsync), the longest frame. */
function frameStats(times) {
  if (times.length < 2) return { frames: times.length, ms: 0, fps: null, dropped: 0, longest: 0 };
  let dropped = 0; let longest = 0;
  for (let index = 1; index < times.length; index += 1) {
    const gap = times[index] - times[index - 1];
    dropped += Math.max(0, Math.round(gap / (1000 / 60)) - 1);
    longest = Math.max(longest, gap);
  }
  const ms = times.at(-1) - times[0];
  return { frames: times.length, ms, fps: ((times.length - 1) * 1000) / ms, dropped, longest };
}
function mergeFrames(list) {
  const frames = sum(list.map((entry) => entry.frames - 1));
  const ms = sum(list.map((entry) => entry.ms));
  return { windows: list.length, ms, fps: ms ? (frames * 1000) / ms : null, dropped: sum(list.map((entry) => entry.dropped)), longest: Math.max(0, ...list.map((entry) => entry.longest)) };
}

async function freePort() {
  for (let port = 4800; port <= 4899; port += 1) {
    const free = await new Promise((resolve) => {
      const server = createServer();
      server.once("error", () => resolve(false));
      server.listen(port, "127.0.0.1", () => server.close(() => resolve(true)));
    });
    if (free) return port;
  }
  throw new Error("No free port in 4800-4899");
}

async function startServer(dist, port, opts) {
  const child = spawn("npx", ["vite", "preview", "--outDir", dist, "--port", String(port), "--strictPort"], { cwd: ROOT, detached: true, stdio: ["ignore", "pipe", "pipe"] });
  let output = "";
  child.stdout.on("data", (chunk) => { output += chunk; log(opts, String(chunk).trim()); });
  child.stderr.on("data", (chunk) => { output += chunk; });
  const base = `http://localhost:${port}/dojo-deckbuilder/`;
  for (let attempt = 0; attempt < 100; attempt += 1) {
    try { const response = await fetch(base); if (response.ok) return { child, base }; } catch { /* not up yet */ }
    if (child.exitCode !== null) throw new Error(`vite preview exited: ${output}`);
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`vite preview did not start: ${output}`);
}
function stopServer(child) {
  if (!child || child.exitCode !== null) return;
  try { process.kill(-child.pid, "SIGTERM"); } catch { try { child.kill("SIGTERM"); } catch { /* already gone */ } }
}

/** A phone context: iPhone 13, touch, CPU 4x and Fast 3G on every page through CDP, the instrumentation installed. */
async function phoneContext(browser, devices, { seedSave } = {}) {
  // Service workers are blocked: on a first visit the app's worker takes control and reloads the page once, which
  // would time two loads as one. Cold = empty HTTP cache, warm = a reload with the HTTP cache kept.
  const context = await browser.newContext({ ...devices[PHONE], colorScheme: "light", reducedMotion: "no-preference", serviceWorkers: "block" });
  await context.addInitScript(INSTRUMENT, { seed: SEED, ui: { dialog: UI.dialog, stage: UI.stage } });
  if (seedSave) {
    await context.addInitScript((entries) => {
      if (sessionStorage.getItem("__measure-seeded")) return;
      sessionStorage.setItem("__measure-seeded", "1");
      localStorage.clear();
      for (const [key, value] of Object.entries(entries)) localStorage.setItem(key, value);
    }, seedSave);
  }
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: CPU_SLOWDOWN });
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", FAST_3G);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  return { context, page, cdp, errors };
}

const now = (page) => page.evaluate(() => performance.now());
const signature = (page) => page.evaluate(() => window.__sm.signature());

/** After an action: wait for the screen to change and its finite animations to finish. Returns false on a stall. */
async function settle(page, before) {
  try {
    await page.waitForFunction((previous) => window.__sm.signature() !== previous && !window.__sm.busy(), before, { polling: "raf", timeout: STEP_TIMEOUT });
    return true;
  } catch {
    await page.waitForFunction(() => !window.__sm.busy(), null, { polling: "raf", timeout: STEP_TIMEOUT }).catch(() => {});
    return false;
  }
}

/** A journey tracker: counts taps (and taps whose target was off screen first), records frames per kind of action. */
function tracker(page, opts) {
  const state = { taps: 0, offscreen: 0, stalls: 0, frames: {}, log: [] };
  const tap = async (locator, label, kind = "step") => {
    const before = await signature(page);
    const box = await locator.boundingBox();
    const viewport = page.viewportSize();
    if (box && (box.y < 0 || box.y + box.height > viewport.height)) state.offscreen += 1;
    await page.evaluate((next) => { window.__reseed(next); window.__frames.start(); }, SEED * 1000 + state.taps);
    try { await locator.tap({ timeout: 5000 }); } catch { await locator.focus(); await page.keyboard.press("Enter"); }
    state.taps += 1;
    const ok = await settle(page, before);
    if (!ok) state.stalls += 1;
    const stats = frameStats(await page.evaluate(() => window.__frames.stop()));
    (state.frames[kind] ??= []).push(stats);
    state.log.push(label.replace(/\s+/g, " ").slice(0, 48));
    log(opts, `    tap ${state.taps}: ${label}${ok ? "" : " (stall)"}`);
  };
  return { state, tap };
}

const byText = (root, pattern) => root.locator("button:visible").filter({ hasText: pattern });

/** The visible dialog's quickest button (Skip, then Got it, See the result, Continue, Next), or null. */
async function dialogButton(page) {
  const dialog = page.locator(UI.dialog).filter({ visible: true }).last();
  if (!(await dialog.count())) return null;
  for (const pattern of UI.dialogFastest) {
    const button = dialog.locator("button:visible:enabled").filter({ hasText: pattern }).first();
    if (await button.count()) return button;
  }
  const any = dialog.locator("button:visible:enabled").last();
  return (await any.count()) ? any : null;
}

/** Waits for the board to ask for something (the peg may still be travelling): an action, a sheet, a scene or a pop-up. */
const onBoardAsking = (page) => page.waitForFunction(({ action, sheet, scene, dialog }) => Boolean(document.querySelector(action) || document.querySelector(sheet)
  || document.querySelector(scene) || [...document.querySelectorAll(dialog)].some((element) => element.getBoundingClientRect().width > 0)),
{ action: UI.boardAction, sheet: UI.sheet, scene: UI.scene, dialog: UI.dialog }, { polling: "raf", timeout: STEP_TIMEOUT });

/**
 * One step of the board's scripted path: a sheet's first option (a level-up's Take), a scene's Skip, then Roll and the
 * first die. Returns "bout" when the next action leaves for the mat, else "stepped".
 */
async function boardStep(page, track, { enterBout = false } = {}) {
  await onBoardAsking(page);
  const sheet = page.locator(UI.sheet).last();
  if (await sheet.count()) {
    const enter = byText(sheet, UI.bout).first();
    if (await enter.count()) { if (!enterBout) return "bout"; await track.tap(enter, "board: fight it myself", "board"); return "stepped"; }
    const take = byText(sheet, UI.levelUpTake).first();
    const option = (await take.count()) ? take : sheet.locator(UI.sheetOption).first();
    await track.tap(option, `sheet: ${(await option.textContent()).trim()}`, "board");
    return "stepped";
  }
  const scene = page.locator(UI.scene).first();
  if (await scene.count()) {
    const choice = scene.locator(UI.sheetOption).first();
    const skip = (await choice.count()) ? choice : byText(scene, UI.sceneSkip).first();
    await track.tap(skip, `scene: ${(await skip.textContent()).trim()}`, "scene");
    return "stepped";
  }
  const dialog = await dialogButton(page);
  if (dialog) { await track.tap(dialog, `pop-up: ${(await dialog.textContent()).trim()}`, "scene"); return "stepped"; }
  const action = page.locator(UI.boardAction).first();
  const label = ((await action.getAttribute("aria-label")) ?? (await action.textContent())).trim();
  await track.tap(action, `board: ${label}`, "spin");
  return "stepped";
}

/** The board is showing and waiting on the player (an action, a sheet or a scene). */
const onBoard = (page) => page.evaluate(({ stage, action, sheet, scene }) => !location.hash.includes("play") && Boolean(document.querySelector(stage))
  && Boolean(document.querySelector(action) || document.querySelector(sheet) || document.querySelector(scene)), { stage: UI.stage, action: UI.boardAction, sheet: UI.sheet, scene: UI.scene });

const readSave = (page) => page.evaluate((source) => {
  const pattern = new RegExp(source);
  const keys = Object.keys(localStorage).filter((key) => pattern.test(key));
  const bytes = keys.reduce((total, key) => total + new TextEncoder().encode(key + localStorage.getItem(key)).length, 0);
  const all = Object.keys(localStorage).reduce((total, key) => total + new TextEncoder().encode(key + localStorage.getItem(key)).length, 0);
  let parsed = null;
  try { parsed = keys.length ? JSON.parse(localStorage.getItem(keys[0])) : null; } catch { /* not JSON */ }
  return { keys, bytes, all, parsed };
}, UI.saveKey.source);

/** The first playable moment on the mat: the hand is dealt, no pop-up is open, and the dock offers a decision. */
async function matReady(page, timeout = 2000) {
  await page.waitForFunction(({ hand, dialog, decision }) => {
    const visible = (element) => { const rect = element.getBoundingClientRect(); return rect.width > 0 && rect.height > 0; };
    if ([...document.querySelectorAll(dialog)].some(visible)) return false;
    if (!document.querySelector(hand)) return false;
    return [...document.querySelectorAll(decision)].some((button) => visible(button) && !button.disabled);
  }, { hand: UI.matHand, dialog: UI.dialog, decision: UI.matDecision }, { polling: "raf", timeout });
}
const isMatReady = (page) => matReady(page).then(() => true, () => false);

// ---------- The journey: Story Mode to the first turn, a won bout back to the board, a seeded mid-run walk ----------

/**
 * A bout from the board: tap its button, the quickest way onto the mat (first playable turn), the rigged winning
 * attack, then the quickest way back to the board's next action. Times and taps for both halves.
 */
async function fightBout(page, track, opts) {
  const enter = byText(page.locator(UI.sheet).last(), UI.bout).first();
  const startIn = await now(page);
  const tapsIn = track.state.taps;
  await track.tap(enter, `board: ${(await enter.textContent()).trim()}`, "board");
  for (let guard = 0; guard < 20 && !(await isMatReady(page)); guard += 1) {
    const dialog = await dialogButton(page);
    if (dialog) await track.tap(dialog, `to the mat: ${(await dialog.textContent()).trim()}`, page.url().includes("#play") ? "mat" : "scene");
  }
  await matReady(page).catch(async (error) => {
    const state = await page.evaluate(() => ({ hash: location.hash, buttons: [...document.querySelectorAll("button")].filter((button) => button.getBoundingClientRect().width > 0).map((button) => button.textContent.trim().slice(0, 40)) }));
    if (opts.verbose) await page.screenshot({ path: join(tmpdir(), "story-measure-fail.png") });
    throw new Error(`The mat never reached a playable turn: ${JSON.stringify(state)}`, { cause: error });
  });
  const turnAt = await now(page);
  const offscreenAtTurn = track.state.offscreen;
  const inMs = turnAt - startIn;
  const inTaps = track.state.taps - tapsIn;

  // The rigged win needs the player's own turn: answer the opponent's opening attacks the quickest way first.
  for (let guard = 0; guard < 10 && !(await byText(page, UI.matPhaseButton).count()); guard += 1) {
    const reaction = page.locator(UI.matDecision).filter({ hasText: UI.matReaction }).first();
    if (await reaction.count()) await track.tap(reaction, `mat: ${(await reaction.textContent()).trim()}`, "mat");
    else { const dialog = await dialogButton(page); if (dialog) await track.tap(dialog, `mat: ${(await dialog.textContent()).trim()}`, "mat"); else await page.waitForTimeout(200); }
  }
  await track.tap(byText(page, UI.matPhaseButton).first(), "mat: start attacking (Yell)", "mat");
  await track.tap(page.locator(UI.matAttackCard).first(), "mat: pick an attack", "mat");
  const declare = byText(page, UI.matDeclare).first();
  await declare.waitFor({ state: "visible", timeout: STEP_TIMEOUT });
  const startOut = await now(page);
  await track.tap(declare, "mat: declare the winning attack", "mat");
  const tapsOut = track.state.taps;
  const logFrom = track.state.log.length;
  for (let guard = 0; guard < 30; guard += 1) {
    if (await onBoard(page)) break;
    const dialog = await dialogButton(page);
    if (dialog) { await track.tap(dialog, `after the win: ${(await dialog.textContent()).trim()}`, page.url().includes("#play") ? "mat" : "scene"); continue; }
    const back = byText(page, UI.backToBoard).first();
    if (await back.count()) { await track.tap(back, "after the win: back to the board", "mat"); continue; }
    await page.waitForTimeout(100);
  }
  await page.waitForFunction(({ stage, action, sheet, scene }) => !location.hash.includes("play") && Boolean(document.querySelector(stage))
    && Boolean(document.querySelector(action) || document.querySelector(sheet) || document.querySelector(scene)), { stage: UI.stage, action: UI.boardAction, sheet: UI.sheet, scene: UI.scene }, { polling: "raf", timeout: STEP_TIMEOUT });
  const outMs = (await now(page)) - startOut;
  log(opts, `    bout: ${Math.round(inMs)} ms / ${inTaps} taps to the first turn, ${Math.round(outMs)} ms / ${track.state.taps - tapsOut} taps back`);
  return { turnAt, offscreenAtTurn, inMs, inTaps, outMs, outTaps: track.state.taps - tapsOut, outPath: track.state.log.slice(logFrom), totalMs: (await now(page)) - startIn, totalTaps: track.state.taps - tapsIn };
}

async function journey(browser, devices, base, opts) {
  const { context, page, errors } = await phoneContext(browser, devices);
  const result = {};
  // The site's front page first (not timed): the player opens Story Mode from a loaded app.
  await page.goto(base, { waitUntil: "load" });
  await page.waitForFunction(() => document.querySelector("main"), null, { timeout: 60_000 });
  await page.waitForTimeout(1500);

  // A. Opening Story Mode to the first playable turn of a bout.
  const track = tracker(page, opts);
  const startA = await now(page);
  await page.evaluate((hash) => { location.hash = hash; }, UI.homeHash);
  track.state.taps += 1; // opening Story Mode is one tap (a link)
  track.state.log.push("open Story Mode");
  await page.waitForSelector(UI.homeReady, { timeout: 60_000 });
  await track.tap(byText(page, UI.begin).first(), "home: begin");
  if (UI.startRun) {
    await page.waitForFunction((pattern) => [...document.querySelectorAll("button")].some((button) => new RegExp(pattern).test(button.textContent.trim())), UI.startRun.source, { timeout: 60_000 });
    await track.tap(byText(page, UI.startRun).first(), "start the run", "scene");
  }
  await page.waitForSelector(UI.board, { timeout: 60_000 });
  const boardAt = await now(page);
  for (let guard = 0; guard < 80; guard += 1) if (await boardStep(page, track) === "bout") break;
  const firstBout = await fightBout(page, track, opts);
  const firstTurnLog = track.state.log.slice(0, track.state.log.length - firstBout.totalTaps + firstBout.inTaps);
  result.firstTurn = { ms: firstBout.turnAt - startA, taps: firstTurnLog.length, offscreenTaps: firstBout.offscreenAtTurn, toBoardMs: boardAt - startA, path: firstTurnLog };
  result.wonToBoard = { ms: firstBout.outMs, taps: firstBout.outTaps, path: firstBout.outPath };
  log(opts, `  first playable turn: ${Math.round(result.firstTurn.ms)} ms, ${result.firstTurn.taps} taps; won bout to board: ${Math.round(result.wonToBoard.ms)} ms, ${result.wonToBoard.taps} taps`);

  // C. The seeded mid-run walk: the scripted path over the board for N spaces, bouts fought (rigged) on the way.
  const walk = tracker(page, opts);
  const startSpaces = UI.resolvedSpaces((await readSave(page)).parsed);
  await page.evaluate(() => { window.__perf.longtasks.length = 0; });
  const startC = await now(page);
  const bouts = [];
  let spaces = 0;
  for (let guard = 0; guard < 200 && spaces < opts.walkSpaces; guard += 1) {
    if (await boardStep(page, walk) === "bout") bouts.push(await fightBout(page, walk, opts));
    spaces = UI.resolvedSpaces((await readSave(page)).parsed) - startSpaces;
  }
  const walkMs = (await now(page)) - startC;
  const walkTasks = await page.evaluate(() => window.__perf.longtasks);
  const boutMs = sum(bouts.map((bout) => bout.totalMs));
  const boutTaps = sum(bouts.map((bout) => bout.totalTaps));
  const boardSpaces = spaces - bouts.length;
  result.walk = {
    spaces, bouts: bouts.length, ms: walkMs, taps: walk.state.taps,
    secondsPerSpace: spaces ? walkMs / spaces / 1000 : null, tapsPerSpace: spaces ? walk.state.taps / spaces : null,
    secondsPerBoardSpace: boardSpaces ? (walkMs - boutMs) / boardSpaces / 1000 : null, tapsPerBoardSpace: boardSpaces ? (walk.state.taps - boutTaps) / boardSpaces : null,
    boutToTurnMs: median(bouts.map((bout) => bout.inMs)), boutToTurnTaps: median(bouts.map((bout) => bout.inTaps)),
    boutBackMs: median(bouts.map((bout) => bout.outMs)), boutBackTaps: median(bouts.map((bout) => bout.outTaps)),
    offscreenTaps: walk.state.offscreen, stalls: walk.state.stalls + track.state.stalls,
    longTasks: walkTasks.length, blockingMs: blocking(walkTasks), path: walk.state.log,
  };
  log(opts, `  walk: ${spaces} spaces (${bouts.length} bouts) in ${Math.round(walkMs)} ms`);
  const all = { ...track.state.frames };
  for (const [kind, list] of Object.entries(walk.state.frames)) all[kind] = [...(all[kind] ?? []), ...list];
  result.frames = Object.fromEntries(Object.entries(all).map(([kind, list]) => [kind, mergeFrames(list)]));
  const save = await readSave(page);
  result.save = { bytes: save.bytes, allBytes: save.all, keys: save.keys };
  result.snapshot = await page.evaluate(() => Object.fromEntries(Object.keys(localStorage).map((key) => [key, localStorage.getItem(key)])));
  result.errors = errors;
  await context.close();
  return result;
}

// ---------- Loading the board (a seeded mid-run save), then interacting with it ----------

function resourceKind(url, type) {
  const path = new URL(url).pathname;
  if (/\.m?js$/.test(path) || type === "script") return "js";
  if (/\.css$/.test(path) || type === "stylesheet") return "css";
  if (/\.json$/.test(path) || type === "fetch" || type === "xhr") return "data";
  if (/\.(png|jpe?g|webp|avif|svg|gif)$/.test(path) || type === "image") return "image";
  if (/\.(woff2?|ttf|otf)$/.test(path) || type === "font") return "font";
  if (type === "document") return "html";
  return "other";
}

/** Load the board, time it to interactive, and count what crossed the wire until then. */
async function loadBoard(page, base, { reload }) {
  const resources = [];
  let readyAtWall = Infinity;
  const onFinished = async (request) => {
    const at = Date.now();
    try {
      const response = await request.response();
      if (!response) return;
      const sizes = await request.sizes();
      const body = await response.body().catch(() => Buffer.alloc(0));
      resources.push({ url: request.url(), kind: resourceKind(request.url(), request.resourceType()), status: response.status(), at, raw: body.length, gzip: body.length ? gzipSync(body).length : 0, transfer: sizes.responseBodySize + sizes.responseHeadersSize });
    } catch { /* the page moved on */ }
  };
  page.on("requestfinished", onFinished);
  const startWall = Date.now();
  if (reload) await page.reload({ waitUntil: "commit" });
  else await page.goto(base + UI.boardHash, { waitUntil: "commit" });
  await page.waitForFunction(({ board, action, sheet, scene }) => {
    if (!document.querySelector(board) || !(document.querySelector(action) || document.querySelector(sheet) || document.querySelector(scene))) return false;
    window.__readyAt = performance.now();
    return true;
  }, { board: UI.board, action: UI.boardAction, sheet: UI.sheet, scene: UI.scene }, { polling: "raf", timeout: 120_000 });
  readyAtWall = Date.now();
  const timing = await page.evaluate(() => ({
    ready: window.__readyAt,
    fcp: performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? null,
    lcp: window.__perf.lcp || null,
    tasks: window.__perf.longtasks.filter((task) => task.start <= window.__readyAt),
  }));
  await page.waitForTimeout(3000); // let late requests land, so "after the board" is counted too
  page.off("requestfinished", onFinished);
  const before = resources.filter((entry) => entry.at <= readyAtWall + 50);
  const totals = (list, kind) => {
    const picked = list.filter((entry) => entry.kind === kind);
    return { files: picked.length, raw: sum(picked.map((entry) => entry.raw)), gzip: sum(picked.map((entry) => entry.gzip)), transfer: sum(picked.map((entry) => entry.transfer)) };
  };
  const sinceFcp = timing.tasks.filter((task) => timing.fcp === null || task.start + task.duration > timing.fcp);
  return {
    readyMs: timing.ready, fcpMs: timing.fcp, lcpMs: timing.lcp,
    longTasks: timing.tasks.length, longestTaskMs: Math.max(0, ...timing.tasks.map((task) => task.duration)),
    tbtMs: blocking(sinceFcp), blockingAllMs: blocking(timing.tasks),
    requests: before.length, transfer: sum(before.map((entry) => entry.transfer)),
    js: totals(before, "js"), css: totals(before, "css"), data: totals(before, "data"), image: totals(before, "image"), font: totals(before, "font"),
    afterBoard: { requests: resources.length - before.length, transfer: sum(resources.filter((entry) => !before.includes(entry)).map((entry) => entry.transfer)) },
    files: resources.map((entry) => ({ file: new URL(entry.url).pathname.split("/").pop(), kind: entry.kind, at: entry.at - startWall, raw: entry.raw, gzip: entry.gzip, transfer: entry.transfer, beforeBoard: before.includes(entry) })),
    readyWallMs: readyAtWall - startWall,
  };
}

/** Tap something and time it two ways: tap to the next frame after the first DOM change, and the Event Timing duration. */
async function timedTap(page, locator, { key } = {}) {
  await page.waitForFunction(() => !window.__sm.busy(), null, { polling: "raf", timeout: STEP_TIMEOUT }).catch(() => {});
  await page.waitForTimeout(300);
  const mark = await page.evaluate(() => { window.__probe.arm(); return performance.now(); });
  if (key) await page.keyboard.press(key);
  else await locator.tap({ timeout: 5000 });
  await page.waitForFunction(() => window.__probe.result().t1 !== null, null, { polling: "raf", timeout: STEP_TIMEOUT }).catch(() => {});
  await page.waitForTimeout(250);
  return page.evaluate((since) => {
    const { t0, t1 } = window.__probe.result();
    const events = window.__perf.events.filter((entry) => entry.start >= since - 1 && entry.id > 0);
    return { responseMs: t0 !== null && t1 !== null ? t1 - t0 : null, eventMs: events.length ? Math.max(...events.map((entry) => entry.duration)) : null };
  }, mark);
}

async function boardLoad(browser, devices, base, snapshot, opts) {
  const { context, page, cdp, errors } = await phoneContext(browser, devices, { seedSave: snapshot });
  const result = {};
  result.cold = await loadBoard(page, base, { reload: false });
  log(opts, `  cold board: ${Math.round(result.cold.readyMs)} ms`);
  await page.waitForFunction(() => !window.__sm.busy(), null, { timeout: STEP_TIMEOUT }).catch(() => {});
  result.domNodes = await page.evaluate(() => document.getElementsByTagName("*").length);
  await cdp.send("HeapProfiler.enable");
  await cdp.send("HeapProfiler.collectGarbage");
  result.heap = await cdp.send("Runtime.getHeapUsage");
  result.save = await readSave(page).then(({ bytes, all, keys }) => ({ bytes, allBytes: all, keys }));

  result.warm = await loadBoard(page, base, { reload: true });
  log(opts, `  warm board: ${Math.round(result.warm.readyMs)} ms`);
  await page.waitForFunction(() => !window.__sm.busy(), null, { timeout: STEP_TIMEOUT }).catch(() => {});

  // Interactions on the board need it free of sheets and scenes (they are modal): answer them the scripted way first.
  const clear = tracker(page, opts);
  const modal = `${UI.sheet}, ${UI.scene}`;
  for (let guard = 0; guard < 12; guard += 1) {
    await onBoardAsking(page);
    if (!(await page.locator(modal).count()) || await boardStep(page, clear) === "bout") break;
  }
  // Interactions on the board: three spaces that are not the current one, the run panel, the Deck drawer.
  const spaceTaps = [];
  const spaces = page.locator(`${UI.spaceButtons}`);
  const count = await spaces.count();
  for (const index of [0, Math.floor(count / 2), count - 1]) {
    const space = spaces.nth(index);
    if (!(await space.isVisible()) || await page.locator(modal).count()) continue;
    spaceTaps.push(await timedTap(page, space));
  }
  result.tapSpace = { samples: spaceTaps.length, responseMs: median(spaceTaps.map((tap) => tap.responseMs)), eventMs: median(spaceTaps.map((tap) => tap.eventMs)) };
  // The space's own panel: v2 names the space in the ticker under the board; nothing opens or closes.
  result.spacePanel = { open: null, close: null, note: "a tapped space is named in the ticker under the board; there is no panel to open or close" };
  // The run strip is always on screen; its chapter menu is the v2 run panel. A sheet in the way is left alone.
  const menu = page.getByRole("button", { name: UI.runPanelOpen }).first();
  if (await menu.count() && !(await page.locator(modal).count())) {
    result.runPanel = { open: await timedTap(page, menu) };
    result.runPanel.close = await timedTap(page, byText(page.locator(UI.sheet).last(), UI.runPanelClose).first());
  }

  // Board scroll: a touch scroll down the page and back (CDP synthetic gesture), frames counted in the page.
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(300);
  const viewport = page.viewportSize();
  await page.evaluate(() => window.__frames.start());
  await cdp.send("Input.synthesizeScrollGesture", { x: Math.round(viewport.width / 2), y: Math.round(viewport.height * 0.7), yDistance: -1600, speed: 1600, gestureSourceType: "touch" });
  await cdp.send("Input.synthesizeScrollGesture", { x: Math.round(viewport.width / 2), y: Math.round(viewport.height * 0.3), yDistance: 1600, speed: 1600, gestureSourceType: "touch" });
  result.scroll = frameStats(await page.evaluate(() => window.__frames.stop()));
  result.scroll.pageHeight = await page.evaluate(() => document.documentElement.scrollHeight);
  result.errors = errors;
  await context.close();
  return result;
}

// ---------- Report ----------

const ROWS = [
  ["Bytes to the board (cold)", null],
  ["JS raw (KB)", (run) => run.load.cold.js.raw / 1024, 1],
  ["JS gzip (KB)", (run) => run.load.cold.js.gzip / 1024, 1],
  ["JS files", (run) => run.load.cold.js.files, 0],
  ["CSS raw (KB)", (run) => run.load.cold.css.raw / 1024, 1],
  ["CSS gzip (KB)", (run) => run.load.cold.css.gzip / 1024, 1],
  ["CSS files", (run) => run.load.cold.css.files, 0],
  ["JSON data raw (KB)", (run) => run.load.cold.data.raw / 1024, 1],
  ["Images (KB)", (run) => run.load.cold.image.raw / 1024, 1],
  ["Requests to the board", (run) => run.load.cold.requests, 0],
  ["Transferred to the board (KB)", (run) => run.load.cold.transfer / 1024, 1],
  ["Load (phone, 4x CPU, Fast 3G)", null],
  ["Cold: first contentful paint (ms)", (run) => run.load.cold.fcpMs, 0],
  ["Cold: board interactive (ms)", (run) => run.load.cold.readyMs, 0],
  ["Cold: long tasks to the board", (run) => run.load.cold.longTasks, 0],
  ["Cold: longest task (ms)", (run) => run.load.cold.longestTaskMs, 0],
  ["Cold: total blocking time (ms)", (run) => run.load.cold.tbtMs, 0],
  ["Warm: board interactive (ms)", (run) => run.load.warm.readyMs, 0],
  ["Warm: transferred (KB)", (run) => run.load.warm.transfer / 1024, 1],
  ["Warm: long tasks to the board", (run) => run.load.warm.longTasks, 0],
  ["Warm: total blocking time (ms)", (run) => run.load.warm.tbtMs, 0],
  ["Interaction latency", null],
  ["Tap a board space: tap to response (ms)", (run) => run.load.tapSpace.responseMs, 0],
  ["Tap a board space: Event Timing (ms)", (run) => run.load.tapSpace.eventMs, 0],
  ["Run panel (chapter menu) open (ms)", (run) => run.load.runPanel?.open.responseMs, 0],
  ["Run panel (chapter menu) close (ms)", (run) => run.load.runPanel?.close.responseMs, 0],
  ["Deck drawer open (ms)", (run) => run.load.deckDrawer?.open.responseMs, 0],
  ["Deck drawer close (ms)", (run) => run.load.deckDrawer?.close.responseMs, 0],
  ["Frames", null],
  ["Board scroll: fps", (run) => run.load.scroll.fps, 1],
  ["Board scroll: dropped frames", (run) => run.load.scroll.dropped, 0],
  ["Board scroll: longest frame (ms)", (run) => run.load.scroll.longest, 0],
  ["Roll and hop: fps", (run) => run.journey.frames.spin?.fps, 1],
  ["Roll and hop: dropped frames", (run) => run.journey.frames.spin?.dropped, 0],
  ["Roll and hop: longest frame (ms)", (run) => run.journey.frames.spin?.longest, 0],
  ["Scenes and pop-ups: fps", (run) => run.journey.frames.scene?.fps, 1],
  ["Scenes and pop-ups: dropped frames", (run) => run.journey.frames.scene?.dropped, 0],
  ["Board panels: fps", (run) => run.journey.frames.board?.fps, 1],
  ["Board panels: dropped frames", (run) => run.journey.frames.board?.dropped, 0],
  ["Board size", null],
  ["DOM nodes on the board", (run) => run.load.domNodes, 0],
  ["Page height on the phone (px)", (run) => run.load.scroll.pageHeight, 0],
  ["JS heap after GC (MB)", (run) => run.load.heap.usedSize / 1024 / 1024, 1],
  ["Story Mode save in localStorage (KB)", (run) => run.load.save.bytes / 1024, 2],
  ["Match runtime fetched before the board (KB)", (run) => sum(run.load.cold.files.filter((file) => file.beforeBoard && /^playtest-/.test(file.file)).map((file) => file.raw)) / 1024, 1],
  ["All localStorage (KB)", (run) => run.load.save.allBytes / 1024, 2],
  ["Pacing (scripted quickest path)", null],
  ["Open Story Mode to first playable turn (s)", (run) => run.journey.firstTurn.ms / 1000, 1],
  ["Open Story Mode to first playable turn (taps)", (run) => run.journey.firstTurn.taps, 0],
  ["  of which on a target that was off screen", (run) => run.journey.firstTurn.offscreenTaps, 0],
  ["  Story Mode opened to the board (s)", (run) => run.journey.firstTurn.toBoardMs / 1000, 1],
  ["Won bout to the board's next action (s)", (run) => run.journey.wonToBoard.ms / 1000, 1],
  ["Won bout to the board's next action (taps)", (run) => run.journey.wonToBoard.taps, 0],
  ["Seeded mid-run: spaces walked", (run) => run.journey.walk.spaces, 0],
  ["Seeded mid-run: bouts on the way", (run) => run.journey.walk.bouts, 0],
  ["Seeded mid-run: seconds per board space", (run) => run.journey.walk.secondsPerSpace, 2],
  ["Seeded mid-run: taps per board space", (run) => run.journey.walk.tapsPerSpace, 2],
  ["Seeded mid-run: seconds per space, bouts excluded", (run) => run.journey.walk.secondsPerBoardSpace, 2],
  ["Seeded mid-run: taps per space, bouts excluded", (run) => run.journey.walk.tapsPerBoardSpace, 2],
  ["Seeded mid-run: board to a bout's first turn (s)", (run) => run.journey.walk.boutToTurnMs / 1000, 1],
  ["Seeded mid-run: board to a bout's first turn (taps)", (run) => run.journey.walk.boutToTurnTaps, 0],
  ["Seeded mid-run: won bout back to the board (s)", (run) => run.journey.walk.boutBackMs / 1000, 1],
  ["Seeded mid-run: won bout back to the board (taps)", (run) => run.journey.walk.boutBackTaps, 0],
  ["Seeded mid-run: taps on a target off screen", (run) => run.journey.walk.offscreenTaps, 0],
  ["Seeded mid-run: long tasks", (run) => run.journey.walk.longTasks, 0],
  ["Seeded mid-run: total blocking (ms)", (run) => run.journey.walk.blockingMs, 0],
  ["Harness", null],
  ["Steps that never settled (should be 0)", (run) => run.journey.walk.stalls, 0],
  ["Page errors (should be 0)", (run) => run.journey.errors.length + run.load.errors.length, 0],
];

function report(runs) {
  const lines = ["| Measure | Median | Runs (min to max) |", "|---|---:|---|"];
  const medians = {};
  for (const [label, read, digits] of ROWS) {
    if (!read) { lines.push(`| **${label}** | | |`); continue; }
    const values = runs.map((run) => { try { return read(run); } catch { return null; } }).filter((value) => typeof value === "number" && Number.isFinite(value));
    const value = median(values);
    medians[label] = value;
    const fixed = (number) => (number === null ? "n/a" : number.toFixed(digits));
    lines.push(`| ${label} | ${fixed(value)} | ${values.length ? `${fixed(Math.min(...values))} to ${fixed(Math.max(...values))}` : "n/a"} |`);
  }
  return { table: lines.join("\n"), medians };
}

// ---------- Main ----------

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const { chromium, devices } = loadPlaywright();
  let server = null;
  let base = opts.base;
  try {
    if (!base) {
      const dist = opts.dist ?? mkdtempSync(join(tmpdir(), "story-measure-"));
      if (opts.build || !existsSync(join(dist, "index.html"))) {
        console.error(`Building into ${dist} ...`);
        execFileSync("npx", ["vite", "build", "--outDir", dist, "--emptyOutDir"], { cwd: ROOT, stdio: opts.verbose ? "inherit" : "ignore" });
      }
      const port = await freePort();
      server = await startServer(dist, port, opts);
      base = server.base;
      console.error(`Serving ${dist} at ${base}`);
    }
    const commit = (() => { try { return execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: ROOT, encoding: "utf8" }).trim(); } catch { return "unknown"; } })();
    const browser = await chromium.launch();
    const runs = [];
    try {
      for (let index = 0; index < opts.runs; index += 1) {
        console.error(`Run ${index + 1} of ${opts.runs}`);
        const journeyResult = await journey(browser, devices, base, opts);
        const load = await boardLoad(browser, devices, base, journeyResult.snapshot, opts);
        delete journeyResult.snapshot;
        runs.push({ journey: journeyResult, load });
      }
    } finally {
      await browser.close();
    }
    const { table, medians } = report(runs);
    const meta = { date: new Date().toISOString(), commit, runs: opts.runs, profile: `${PHONE}, CPU ${CPU_SLOWDOWN}x, Fast 3G (562.5 ms RTT, 1.44 Mbit/s)`, seed: SEED, chromium: chromium.name() };
    const firstPaths = { firstTurn: runs[0].journey.firstTurn.path, wonToBoard: runs[0].journey.wonToBoard.path, walk: runs[0].journey.walk.path };
    const out = opts.out ?? join(tmpdir(), `story-mode-measure-${meta.date.slice(0, 19).replace(/[:T]/g, "-")}.json`);
    writeFileSync(out, JSON.stringify({ meta, medians, paths: firstPaths, runs }, null, 2));
    console.log(`Story Mode performance · ${meta.date} · commit ${commit} · ${meta.profile} · median of ${opts.runs}\n`);
    console.log(table);
    console.log(`\nScripted path (run 1): first turn = ${firstPaths.firstTurn.join(" → ")}`);
    console.log(`Won bout back = ${firstPaths.wonToBoard.join(" → ")}`);
    console.log(`Mid-run walk = ${firstPaths.walk.join(" → ")}`);
    const errors = runs.flatMap((run) => [...run.journey.errors, ...run.load.errors]);
    if (errors.length) console.log(`\nPage errors: ${[...new Set(errors)].join(" | ")}`);
    console.log(`\nAll runs: ${out}`);
  } finally {
    stopServer(server?.child);
  }
}

main().catch((error) => { console.error(error); process.exit(1); });
