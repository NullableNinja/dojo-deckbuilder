// The Story Mode v2 browser audit (framework §11, ledger "npm run audit:story"): plays Story Mode in Chromium at every
// viewport the framework names, in light and dark, plus a phone in dark with reduced motion, and checks each screen it
// meets for horizontal overflow, controls under 44 px, broken images and console errors. It saves one screenshot per
// screen kind per viewport, and a report (report.json, report.md) in the output folder.
//
//   npm run audit:story                     every viewport (about 10 minutes)
//   npm run audit:story -- --quick          390 x 844 light and dark only
//   npm run audit:story -- --no-art         every screen as if no story art existed (VITE_STORY_NO_ART=1, SM2-112)
//   npm run audit:story -- --out <folder>   where the screenshots and report go (default: .story-audit/)
//
// Needs Playwright with Chromium (npx playwright install chromium). Exits 1 when a check fails.
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const option = (name, fallback) => { const at = args.indexOf(name); return at >= 0 ? args[at + 1] : fallback; };
const NO_ART = flag("--no-art");
const OUT = resolve(option("--out", ".story-audit"));
const PORT = Number(option("--port", 4830 + Math.floor(Math.random() * 15)));
const BASE = `http://localhost:${PORT}/dojo-deckbuilder/`;

/** The framework's viewports (§11): three phones, phone landscape, tablet portrait and desktop; light and dark each. */
const VIEWPORTS = [
  { name: "phone-360", width: 360, height: 780 }, { name: "phone-390", width: 390, height: 844 }, { name: "phone-430", width: 430, height: 932 },
  { name: "phone-landscape", width: 844, height: 390 }, { name: "tablet-820", width: 820, height: 1180 }, { name: "desktop-1280", width: 1280, height: 800 },
];
const RUNS = flag("--quick")
  ? [{ ...VIEWPORTS[1], theme: "light" }, { ...VIEWPORTS[1], theme: "dark" }]
  : [...VIEWPORTS.flatMap((viewport) => ["light", "dark"].map((theme) => ({ ...viewport, theme }))), { ...VIEWPORTS[1], theme: "dark", reducedMotion: true }];
/** One run plays the chapter to its receipt; the others stop once they have seen every core screen. */
const FULL_RUN = "phone-390-light";
const CORE = ["picker", "board", "space-sheet", "scene", "choice", "bout-card", "reel"];
const MAX_STEPS = 600;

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

/** What the page is showing now, by the Story Mode screens' own classes. */
const SCREEN_KIND = () => {
  const dialog = [...document.querySelectorAll("dialog[open]")].at(-1);
  if (dialog?.classList.contains("bout-reel")) return "reel";
  if (dialog?.classList.contains("saga-stage")) return "scene";
  if (dialog?.classList.contains("saga-card-inspect")) return "card-inspect";
  if (dialog) {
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

/** Taps the screen's next sensible control: skip scenes, roll and keep, take the first option, watch bouts. */
async function advance(page, kind, state) {
  const dialog = page.locator("dialog[open]").last();
  const scope = (await dialog.count()) ? dialog : page.locator("main, .saga-page").first();
  const tap = async (name) => {
    const button = scope.getByRole("button", { name }).first();
    if (await button.count() && await button.isEnabled()) { await button.click({ timeout: 3000 }); return true; }
    return false;
  };
  if (kind === "picker") return tap(/^(Play|Continue|Replay) chapter/i);
  if (kind === "reel") return (await tap(/^Skip to the end/i)) || tap(/See the report|Back|Done|→/i);
  if (kind === "bout-card") return (await tap(/^Watch/i)) || tap(/^Fight it myself/i);
  if (kind === "space-sheet" || kind === "card-inspect") return tap(/^Close/i);
  if (kind === "receipt" || kind === "arc-complete") return false;
  if (kind === "board" && !state.peeked) { state.peeked = true; await page.locator("[data-space]").nth(3).click({ force: true }); return true; }
  for (const name of [/^Skip scene/i, /^Next/i, /^Take/i, /^Buy/i, /^Roll/i, /^Keep/i, /^Continue/i, /^Walk away/i, /^Leave/i, /^Stay/i, /^Spar/i, /^Heal/i]) if (await tap(name)) return true;
  const any = scope.locator("button:not([disabled])").first();
  if (await any.count()) { await any.click({ timeout: 3000 }).catch(() => {}); return true; }
  return false;
}

async function audit(browser, run) {
  const id = `${run.name}-${run.theme}${run.reducedMotion ? "-still" : ""}`;
  const context = await browser.newContext({ viewport: { width: run.width, height: run.height }, colorScheme: run.theme, reducedMotion: run.reducedMotion ? "reduce" : "no-preference" });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(`page error: ${error.message}`));
  page.on("console", (message) => { if (message.type() === "error" && !/favicon|Failed to load resource/.test(message.text())) errors.push(`console: ${message.text().slice(0, 160)}`); });
  await page.goto(`${BASE}#campaigns/story`, { waitUntil: "networkidle" });
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForSelector(".saga-arcs", { timeout: 20000 });
  const seen = new Map();
  const problems = new Map();
  const state = { peeked: false };
  let steps = 0;
  for (; steps < MAX_STEPS; steps += 1) {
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
    const done = kind === "receipt" || kind === "arc-complete" || (id !== FULL_RUN && CORE.every((core) => seen.has(core)));
    if (done) break;
    if (process.env.AUDIT_TRACE) console.log(`  ${id} step ${steps}: ${kind}`);
    if (!(await advance(page, kind, state).catch(() => false))) { await page.waitForTimeout(300); }
  }
  await context.close();
  return { id, steps, screens: Object.fromEntries(seen), missing: CORE.filter((core) => !seen.has(core)), problems: [...problems.keys()], errors: [...new Set(errors)] };
}

const { chromium } = loadPlaywright();
mkdirSync(OUT, { recursive: true });
const server = await startServer();
const browser = await chromium.launch();
const results = [];
try {
  for (const run of RUNS) {
    const result = await audit(browser, run);
    results.push(result);
    const failed = result.problems.length + result.errors.length + result.missing.length;
    console.log(`${failed ? "FAIL" : "ok  "} ${result.id}: ${Object.keys(result.screens).length} screens in ${result.steps} steps${result.missing.length ? `; never reached ${result.missing.join(", ")}` : ""}${failed ? `; ${result.problems.length + result.errors.length} problem(s)` : ""}`);
    for (const line of [...result.problems, ...result.errors].slice(0, 8)) console.log(`     ${line}`);
  }
} finally {
  await browser.close();
  try { process.kill(-server.pid); } catch { server.kill(); }
}
const failing = results.filter((result) => result.problems.length || result.errors.length || result.missing.length);
writeFileSync(join(OUT, "report.json"), `${JSON.stringify({ noArt: NO_ART, results }, null, 2)}\n`);
writeFileSync(join(OUT, "report.md"), [`# Story Mode audit${NO_ART ? " (no story art)" : ""}`, "", ...results.flatMap((result) => [`## ${result.id}`, "", `Screens: ${Object.keys(result.screens).join(", ")}`, ...(result.missing.length ? [`Never reached: ${result.missing.join(", ")}`] : []), ...[...result.problems, ...result.errors].map((line) => `- ${line}`), ""])].join("\n"));
console.log(`${results.length - failing.length} of ${results.length} runs clean; screenshots and report in ${OUT}`);
process.exitCode = failing.length ? 1 : 0;
