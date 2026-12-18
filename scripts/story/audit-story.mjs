// The Story Mode v2 browser audit (framework §11, ledger "npm run audit:story"). Two kinds of run, reported apart:
//
//   - Smoke runs (bounded): every viewport the framework names, light and dark, plus a phone in dark with reduced
//     motion. Each plays until it has met every core screen, checking each screen for sideways scroll, controls under
//     44 px, broken images and console errors, and saving one screenshot per screen kind. A smoke run that spends its
//     step budget without meeting every core screen fails.
//   - Completion runs: a phone (390 x 844) in light and in dark, from the same seed, play the first chapter to its
//     receipt (or the arc complete screen). Hitting the step cap, or stalling, fails. The receipt's Career Merit must
//     equal the Story bouts the career filed, each once, and a reload must neither file them again nor lose them. The
//     two themes are dealt the same game, so the engine's receipts must match field for field.
//
// Every run seeds the page's Math.random (the Story run seed comes from it), so a run is the same game each time; pass
// --seed to deal another. Each step taps a control picked for the screen it is on: a scene reads on and takes its first
// option, a choice takes its first available option, the chapter menu only ever resumes the board (it is a menu, not a
// choice), a bout is watched. A screen and tap repeated with no new run action is a stall.
//
//   npm run audit:story                         every smoke run and both completion runs (about 10 minutes)
//   npm run audit:story -- --quick              390 x 844 light and dark: smoke and completion
//   npm run audit:story -- --smoke | --complete only that kind of run
//   npm run audit:story -- --seed 7             another deal (default 20261218)
//   npm run audit:story -- --max-steps 300      the completion runs' cap (default 900; the first chapter takes ~130)
//   npm run audit:story -- --no-art             every screen as if no story art existed (VITE_STORY_NO_ART=1, SM2-112)
//   npm run audit:story -- --out <folder>       where the screenshots and report go (default: .story-audit/)
//   AUDIT_TRACE=1 npm run audit:story ...       print every step
//
// Needs Playwright with Chromium. Exits 1 when any run fails.
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { reconcileBouts } from "./audit-story-reconcile.mjs";

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const option = (name, fallback) => { const at = args.indexOf(name); return at >= 0 ? args[at + 1] : fallback; };
const NO_ART = flag("--no-art");
const OUT = resolve(option("--out", ".story-audit"));
const PORT = Number(option("--port", 4830 + Math.floor(Math.random() * 15)));
const BASE = `http://localhost:${PORT}/dojo-deckbuilder/`;
const SEED = Number(option("--seed", 20261218)) >>> 0 || 1;
const TRACE = Boolean(process.env.AUDIT_TRACE);

/** The framework's viewports (§11): three phones, phone landscape, tablet portrait and desktop; light and dark each. */
const VIEWPORTS = [
  { name: "phone-360", width: 360, height: 780 }, { name: "phone-390", width: 390, height: 844 }, { name: "phone-430", width: 430, height: 932 },
  { name: "phone-landscape", width: 844, height: 390 }, { name: "tablet-820", width: 820, height: 1180 }, { name: "desktop-1280", width: 1280, height: 800 },
];
const PHONE = VIEWPORTS[1];
const SMOKE_RUNS = flag("--quick")
  ? [{ ...PHONE, theme: "light" }, { ...PHONE, theme: "dark" }]
  : [...VIEWPORTS.flatMap((viewport) => ["light", "dark"].map((theme) => ({ ...viewport, theme }))), { ...PHONE, theme: "dark", reducedMotion: true }];
const COMPLETION_RUNS = [{ ...PHONE, theme: "light" }, { ...PHONE, theme: "dark" }];
const KINDS = flag("--smoke") ? ["smoke"] : flag("--complete") ? ["complete"] : ["smoke", "complete"];

/** The screens a smoke run must meet. */
const CORE = ["picker", "board", "space-sheet", "scene", "choice", "bout-card", "reel"];
/** A smoke run meets every core screen well inside this many steps. */
const SMOKE_STEPS = 150;
/** A completion run's cap: reaching it is a failure, never a pass. */
const COMPLETE_STEPS = Number(option("--max-steps", 900));
/** Steps in a row with the same screen, the same tap and no new run action before a run counts as stalled. */
const STALL_STEPS = 25;
const CAREER_KEY = "paper-fu:paper-fu-career-v1";
const SAGA_KEY = "paper-fu:paper-fu-story-saga-v1";

function loadPlaywright() {
  const require = createRequire(import.meta.url);
  try { return require("playwright"); } catch { /* fall through */ }
  try { return require(join(process.cwd(), "node_modules", "playwright")); } catch { /* fall through */ }
  console.error("audit:story needs Playwright with Chromium: npm i -D playwright && npx playwright install chromium");
  process.exit(2);
}

function startServer() {
  const env = { ...process.env, ...(NO_ART ? { VITE_STORY_NO_ART: "1" } : {}) };
  // Vite itself, in its own process group, so stopping the audit stops the server (an npx wrapper would leave it up).
  const server = spawn(process.execPath, [join("node_modules", "vite", "bin", "vite.js"), "--port", String(PORT), "--strictPort"], { env, stdio: ["ignore", "pipe", "pipe"], detached: true });
  return new Promise((done, fail) => {
    const timer = setTimeout(() => fail(new Error("vite did not start in 30 s")), 30000);
    server.stdout.on("data", (chunk) => { if (String(chunk).includes("Local:")) { clearTimeout(timer); done(server); } });
    server.on("exit", (code) => fail(new Error(`vite exited (${code})`)));
  });
}

/** Replaces the page's Math.random with a seeded generator (mulberry32), before any app code runs. */
const SEEDED_RANDOM = (seed) => {
  let state = seed >>> 0;
  Math.random = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
};

/** What the page is showing now, by the Story Mode screens' own classes. The chapter menu is its own kind. */
const SCREEN_KIND = () => {
  const dialog = [...document.querySelectorAll("dialog[open]")].at(-1);
  if (dialog?.classList.contains("bout-reel")) return "reel";
  if (dialog?.classList.contains("saga-stage")) return "scene";
  if (dialog?.classList.contains("saga-card-inspect")) return "card-inspect";
  if (dialog) {
    if (/^Chapter menu/.test(dialog.getAttribute("aria-label") ?? "")) return "menu";
    if (dialog.querySelector(".saga-space-rows")) return "space-sheet";
    if (dialog.querySelector(".saga-vs")) return "bout-card";
    if (dialog.querySelector(".saga-perks")) return "level-up";
    if (dialog.querySelector(".saga-way-ahead")) return "crossroads";
    if (dialog.querySelector(".saga-card-pages")) return "card-offer";
    if (dialog.classList.contains("saga-wheel") || dialog.querySelector(".saga-wheel")) return "wheel";
    return "choice";
  }
  if (document.querySelector(".saga-screen.is-receipt")) return document.querySelector(".saga-arc-complete") ? "arc-complete" : "receipt";
  if (document.querySelector(".saga-board")) return "board";
  if (document.querySelector(".saga-arcs")) return "picker";
  return "other";
};

/** The checks on the screen now: overflow, small controls in Story Mode, broken images. */
const SCREEN_CHECKS = () => {
  const problems = [];
  const root = document.scrollingElement;
  if (root.scrollWidth > window.innerWidth + 1) problems.push(`page scrolls sideways (${root.scrollWidth} > ${window.innerWidth})`);
  const scope = [...document.querySelectorAll("dialog[open]")].at(-1) ?? document.querySelector(".saga-page, .saga-screen, .saga-arcs");
  for (const control of scope ? scope.querySelectorAll("button, summary, a[href], [role=tab], [role=radio]") : []) {
    const box = control.getBoundingClientRect();
    if (!box.width || !box.height || getComputedStyle(control).visibility === "hidden") continue;
    if (box.height < 43.5 || box.width < 43.5) problems.push(`control under 44 px: "${(control.getAttribute("aria-label") ?? control.textContent ?? "").trim().slice(0, 40)}" ${Math.round(box.width)}x${Math.round(box.height)}`);
  }
  for (const image of document.querySelectorAll("img")) if (image.complete && image.naturalWidth === 0 && image.getAttribute("src")) problems.push(`broken image ${image.getAttribute("src").slice(0, 80)}`);
  return problems;
};

/** The run's progress marker: the stored Story run's chapter and how many actions it has logged. */
const PROGRESS = (key) => {
  try {
    const saga = JSON.parse(localStorage.getItem(key) ?? "null");
    const data = saga?.data ?? saga;
    return `${data?.run?.chapterId ?? "-"}:${data?.run?.actions?.length ?? 0}`;
  } catch (error) { return `unreadable (${error.message})`; }
};

/** The Story bouts the career has filed (receipts with event "saga"): their match ids and Merit. */
const STORY_RECEIPTS = (key) => {
  try {
    const raw = JSON.parse(localStorage.getItem(key) ?? "null");
    return ((raw?.data ?? raw)?.receipts ?? []).filter((receipt) => receipt.event === "saga").map((receipt) => ({ id: receipt.matchId, merit: receipt.merit }));
  } catch (error) { console.error(`audit: the career record is unreadable: ${error.message}`); return null; }
};

const labelOf = async (element) => ((await element.getAttribute("aria-label")) ?? (await element.textContent()) ?? "").trim().replace(/\s+/g, " ").slice(0, 60);

/** Taps the first enabled button in `scope` whose accessible name matches; returns its label, or null. */
async function tapNamed(scope, name) {
  const button = scope.getByRole("button", { name }).first();
  if (!(await button.count()) || !(await button.isEnabled({ timeout: 1000 }))) return null;
  const label = await labelOf(button);
  await button.click({ timeout: 3000 });
  return label;
}

/** Taps the first enabled element matching `selector` in `scope`; returns its label, or null. */
async function tapFirst(scope, selector) {
  const target = scope.locator(`${selector}:not([disabled]):not([aria-disabled=true])`).first();
  if (!(await target.count())) return null;
  const label = await labelOf(target);
  await target.click({ timeout: 3000 });
  return label;
}

/**
 * Taps the screen's next control and returns what it tapped (null when nothing fits). Each screen has its own rule;
 * there is no "first button anywhere" fallback, so a run never wanders out through Save and exit or the chapter menu.
 */
async function advance(page, kind, state) {
  const dialog = page.locator("dialog[open]").last();
  const screen = page.locator(".saga-page, .saga-screen, main").first();
  const first = async (...steps) => { for (const step of steps) { const label = await step(); if (label) return label; } return null; };
  switch (kind) {
    case "picker": return tapNamed(page, /^(Play|Continue|Replay) chapter/i);
    case "board":
      if (!state.peeked) { state.peeked = true; await page.locator("[data-space]").nth(3).click({ force: true }); return "peek at a space"; }
      // Only the board's own controls: a sheet still opening over it is not the board's to answer.
      return first(() => tapFirst(screen, ".saga-roll:not(dialog *)"), () => tapFirst(screen, "button[aria-label^='Keep the ']:not(dialog *)"), () => tapFirst(screen, ".saga-primary:not(dialog *)"));
    case "space-sheet": case "card-inspect": return tapNamed(dialog, /^Close/i);
    // The chapter menu is not a choice: the only way on is back to the board.
    case "menu": return tapNamed(dialog, /^Resume board$/);
    case "scene": return first(() => tapFirst(dialog, ".saga-option"), () => tapNamed(dialog, /^Skip to choice$/), () => tapNamed(dialog, /^Skip scene$/), () => tapFirst(dialog, ".saga-next"));
    case "reel": return first(() => tapNamed(dialog, /^Skip to the end/i), () => tapNamed(dialog, /See the report|^Back|^Done|→/i));
    // Watched, never fought by hand: a hand-played bout leaves Story for the mat, which this audit does not drive.
    case "bout-card": return tapNamed(dialog, /^Watch/i);
    case "receipt": case "arc-complete": return null;
    // A real choice (an event, a shop, a crossroads, a level-up, a card offer, the wheel): its first available option,
    // then the sheet's own primary action.
    default: return first(() => tapFirst(dialog, ".saga-option:not(.is-unavailable)"), () => tapFirst(dialog, ".saga-primary"), () => tapNamed(dialog, /^(Take|Roll|Keep|Spin|Continue|Done|Leave|Walk away)/i));
  }
}

async function newPage(browser, run) {
  const context = await browser.newContext({ viewport: { width: run.width, height: run.height }, colorScheme: run.theme, reducedMotion: run.reducedMotion ? "reduce" : "no-preference" });
  await context.addInitScript(SEEDED_RANDOM, SEED);
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(`page error: ${error.message}`));
  page.on("console", (message) => { if (message.type() === "error" && !/favicon|Failed to load resource/.test(message.text())) errors.push(`console: ${message.text().slice(0, 160)}`); });
  await page.goto(`${BASE}#campaigns/story`, { waitUntil: "networkidle" });
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForSelector(".saga-arcs", { timeout: 20000 });
  return { context, page, errors };
}

/** Plays one run until `finished(kind, seen)`, a stall or the cap; returns what it met, its path, and why it stopped. */
async function play(page, run, id, { cap, finished }) {
  const seen = new Map();
  const problems = new Map();
  const path = [];
  const state = { peeked: false };
  let stall = { key: "", count: 0 };
  for (let steps = 0; steps < cap; steps += 1) {
    await page.waitForTimeout(run.reducedMotion ? 40 : 120);
    const kind = await page.evaluate(SCREEN_KIND);
    for (const problem of await page.evaluate(SCREEN_CHECKS)) problems.set(`${kind}: ${problem}`, (problems.get(`${kind}: ${problem}`) ?? 0) + 1);
    if (!seen.has(kind)) {
      // A new screen settles (its sheet's open fade) before its picture is taken.
      await page.waitForTimeout(run.reducedMotion ? 60 : 450);
      const file = `${id}-${kind}.png`;
      await page.screenshot({ path: join(OUT, file) });
      seen.set(kind, file);
    }
    if (finished(kind, seen)) return { steps, seen, problems, path, end: kind };
    const progress = await page.evaluate(PROGRESS, SAGA_KEY);
    const tapped = await advance(page, kind, state).catch((error) => `(tap failed: ${String(error.message ?? error).split("\n")[0].slice(0, 80)})`);
    path.push(`${kind} > ${tapped ?? "(nothing)"}`);
    if (TRACE) console.log(`  ${id} step ${steps}: ${kind} > ${tapped ?? "(nothing)"} [${progress}]`);
    // The same screen and tap with no new run action, again and again, is a stall, whatever the screens are.
    const key = `${kind}|${tapped}|${progress}`;
    stall = key === stall.key ? { key, count: stall.count + 1 } : { key, count: 1 };
    if (stall.count >= STALL_STEPS) return { steps, seen, problems, path, end: "stalled", stalledOn: `${kind} > ${tapped ?? "(nothing)"}` };
    if (!tapped) await page.waitForTimeout(300);
  }
  return { steps: cap, seen, problems, path, end: "step cap" };
}

/** A smoke run: meet every core screen inside the budget. */
async function smoke(browser, run) {
  const id = `smoke-${run.name}-${run.theme}${run.reducedMotion ? "-still" : ""}`;
  const { context, page, errors } = await newPage(browser, run);
  try {
    const result = await play(page, run, id, { cap: SMOKE_STEPS, finished: (_, seen) => CORE.every((core) => seen.has(core)) });
    const missing = CORE.filter((core) => !result.seen.has(core));
    const failures = [...(missing.length ? [`never reached ${missing.join(", ")} (${result.end} after ${result.steps} steps${result.stalledOn ? ` on ${result.stalledOn}` : ""})`] : []), ...result.problems.keys(), ...new Set(errors)];
    return { id, kind: "smoke", steps: result.steps, screens: Object.fromEntries(result.seen), failures };
  } finally { await context.close(); }
}

/** The receipt's Career Merit row as a number (null when the receipt shows none). */
async function receiptMerit(page) {
  const value = await page.evaluate(() => {
    const label = [...document.querySelectorAll(".saga-receipt dt")].find((term) => term.textContent.trim() === "Career Merit");
    return label ? (label.nextElementSibling?.textContent ?? "").trim() : null;
  });
  if (value === null) return null;
  const match = /^\+(\d+)$/.exec(value);
  return match ? Number(match[1]) : Number.NaN;
}

/** The engine's receipt for the run, as the Story save files it (no clock in it): what two runs dealt one seed compare. */
const GAME_RECEIPT = (key) => {
  try {
    const saga = JSON.parse(localStorage.getItem(key) ?? "null");
    return (saga?.data ?? saga)?.receipts?.findLast((receipt) => receipt.caseNumber && Array.isArray(receipt.bouts)) ?? null;
  } catch (error) { console.error(`audit: the Story record is unreadable: ${error.message}`); return null; }
};

const sum = (receipts) => receipts.reduce((total, receipt) => total + receipt.merit, 0);

/**
 * The chapter's pay, checked through the one reward door: each bout on the engine receipt reconciled with the career's
 * Story filings (reconcileBouts), the receipt's printed Career Merit equal to what was filed, each bout filed once, and a
 * reload neither filing them again nor losing them.
 */
async function checkPayout(page, before, receipt) {
  const failures = [];
  const shown = await receiptMerit(page);
  const stored = await page.evaluate(STORY_RECEIPTS, CAREER_KEY);
  if (!stored || !before) return { payout: null, failures: ["the career record could not be read, so the payout is unchecked"] };
  const filed = stored.slice(before.length);
  const reconciled = reconcileBouts(receipt.bouts ?? [], filed);
  failures.push(...reconciled.failures);
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForTimeout(1500);
  const reloaded = (await page.evaluate(STORY_RECEIPTS, CAREER_KEY) ?? []).slice(before.length);
  const payout = { shown, bouts: filed.length, filed: sum(filed), reloadedBouts: reloaded.length, reloaded: sum(reloaded), ineligible: reconciled.ineligible };
  if (shown === null || Number.isNaN(shown)) { if (filed.length) failures.push("the receipt shows no Career Merit line"); }
  else if (payout.filed !== shown) failures.push(`the receipt says +${shown} Merit but the career filed ${payout.filed} for ${filed.length} Story bouts`);
  if (new Set(filed.map((filing) => filing.id)).size !== filed.length) failures.push("a Story bout was filed twice");
  if (JSON.stringify(reloaded) !== JSON.stringify(filed)) failures.push(`a reload changed the filed Story bouts from ${filed.length} (${payout.filed} Merit) to ${reloaded.length} (${payout.reloaded} Merit)`);
  return { payout, failures };
}

/** A completion run: the first chapter to its receipt, then the payout checked before and after a reload. */
async function complete(browser, run) {
  const id = `complete-${run.name}-${run.theme}`;
  const { context, page, errors } = await newPage(browser, run);
  try {
    const before = await page.evaluate(STORY_RECEIPTS, CAREER_KEY);
    const result = await play(page, run, id, { cap: COMPLETE_STEPS, finished: (kind) => kind === "receipt" || kind === "arc-complete" });
    const failures = [...result.problems.keys()];
    let payout = null;
    let receipt = null;
    if (result.end === "receipt" || result.end === "arc-complete") {
      receipt = await page.evaluate(GAME_RECEIPT, SAGA_KEY);
      // The receipt screen without a saved engine receipt is a failure, never a pass with nothing compared.
      if (!receipt) failures.push("the receipt screen showed, but the Story save holds no receipt for the run");
      else {
        const checked = await checkPayout(page, before, receipt);
        payout = checked.payout;
        failures.push(...checked.failures);
      }
    } else failures.push(`no receipt: ${result.end} after ${result.steps} steps${result.stalledOn ? ` on ${result.stalledOn}` : ""} (last: ${result.path.slice(-3).join(" | ")})`);
    failures.push(...new Set(errors));
    return { id, kind: "complete", steps: result.steps, end: result.end, path: result.path, receipt, payout, screens: Object.fromEntries(result.seen), failures };
  } finally { await context.close(); }
}

/** A run's decisions: the taps that did something, without the steps spent waiting on an animation. */
const decisions = (path) => path.filter((step) => !/> \((nothing|tap failed)/.test(step) && !/^(bout-card|reel|space-sheet) /.test(step));

/**
 * Where two runs dealt the same seed differ: the first field of the engine's receipt that differs (null when the receipts
 * match). The harness's own taps can differ in timing (a second tap on a sheet that is closing), so they only help say
 * where the game itself parted.
 */
function firstDifference(light, dark) {
  if (!light.receipt || !dark.receipt) return null;
  const fields = [...new Set([...Object.keys(light.receipt), ...Object.keys(dark.receipt)])];
  const field = fields.find((name) => JSON.stringify(light.receipt[name]) !== JSON.stringify(dark.receipt[name]));
  if (!field) return null;
  const [a, b] = [decisions(light.path), decisions(dark.path)];
  const step = a.findIndex((entry, index) => entry !== b[index]);
  return { field, light: JSON.stringify(light.receipt[field]).slice(0, 120), dark: JSON.stringify(dark.receipt[field]).slice(0, 120), decision: step < 0 ? null : { at: step + 1, light: a[step], dark: b[step] ?? "(ended)" } };
}

function report(result) {
  const tail = result.kind === "complete"
    ? `${result.end}${result.receipt ? ` (${result.receipt.status})` : ""} in ${result.steps} steps${result.payout ? `; receipt +${result.payout.shown} Merit, ${result.payout.bouts} Story bouts filed for ${result.payout.filed}, after a reload ${result.payout.reloadedBouts} for ${result.payout.reloaded}${result.payout.ineligible.length ? `; not filed: ${result.payout.ineligible.join("; ")}` : ""}` : ""}`
    : `${Object.keys(result.screens).length} screens in ${result.steps} steps`;
  console.log(`${result.failures.length ? "FAIL" : "ok  "} ${result.id}: ${tail}`);
  for (const line of result.failures.slice(0, 8)) console.log(`     ${line}`);
}

const { chromium } = loadPlaywright();
mkdirSync(OUT, { recursive: true });
const server = await startServer();
const browser = await chromium.launch();
const results = [];
let divergence = null;
try {
  console.log(`Story audit, seed ${SEED}${NO_ART ? ", no story art" : ""}`);
  if (KINDS.includes("smoke")) for (const run of SMOKE_RUNS) { const result = await smoke(browser, run); results.push(result); report(result); }
  if (KINDS.includes("complete")) {
    const pair = [];
    for (const run of COMPLETION_RUNS) { const result = await complete(browser, run); results.push(result); pair.push(result); report(result); }
    // The same seed deals the same chapter; a theme must not change the game.
    divergence = firstDifference(pair[0], pair[1]);
    if (divergence) {
      const line = `light and dark file different receipts (${divergence.field}: light ${divergence.light}, dark ${divergence.dark})${divergence.decision ? `; the first different decision is #${divergence.decision.at}: light "${divergence.decision.light}", dark "${divergence.decision.dark}"` : ""}`;
      pair[1].failures.push(line);
      console.log(`FAIL same seed, two themes: ${line}`);
    } else if (pair[0].receipt && pair[1].receipt) console.log(`ok   same seed, two themes: the same receipt (case ${pair[0].receipt.caseNumber}, ${pair[0].receipt.status})`);
    else {
      // Both runs must have saved a receipt; without them the comparison never happened, and that is a failure.
      for (const result of pair) if (!result.receipt) result.failures.push("no saved receipt, so light and dark were not compared");
      console.log("FAIL same seed, two themes: not compared, a run saved no receipt");
    }
  }
} finally {
  await browser.close();
  try { process.kill(-server.pid); } catch { server.kill(); }
}
const failing = results.filter((result) => result.failures.length);
writeFileSync(join(OUT, "report.json"), `${JSON.stringify({ seed: SEED, noArt: NO_ART, divergence, results }, null, 2)}\n`);
writeFileSync(join(OUT, "report.md"), [`# Story Mode audit${NO_ART ? " (no story art)" : ""}, seed ${SEED}`, "", ...results.flatMap((result) => [`## ${result.id}`, "", `Screens: ${Object.keys(result.screens).join(", ")}`, ...(result.payout ? [`Payout: receipt +${result.payout.shown}; ${result.payout.bouts} Story bouts filed for ${result.payout.filed}; after a reload ${result.payout.reloadedBouts} for ${result.payout.reloaded}`] : []), ...result.failures.map((line) => `- ${line}`), ""])].join("\n"));
console.log(`${results.length - failing.length} of ${results.length} runs clean; screenshots and report in ${OUT}`);
process.exitCode = failing.length ? 1 : 0;
