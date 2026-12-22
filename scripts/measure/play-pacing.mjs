#!/usr/bin/env node
// Play pacing (the speed half of "Every play lands", docs/briefs/x-factor-case-study.md proposal 6): a scripted,
// hand-played Quick Duel on a phone (390x844, touch, CPU 4x slower), seeded, measuring
//   - tap to first visual feedback (Event Timing: the tap's longest event to the next paint, as INP counts it) for
//     playing a card and for each dock action (Proceed, End turn, ...), p50/p95/max per kind;
//   - each opponent turn: from the dock's "wait" state appearing to the player's next decision, in the page's own clock;
//   - the whole bout, from Fight to the result.
// The player plays the first playable card when it can (tap to pick it, tap the standing card to play it), otherwise the
// dock's first action; a choice takes its first option; a scene card is acknowledged. It decides at once, so the bout
// length is the game's own pacing (animations, dwells, the opponent's think time), not a person's thinking.
//
//   node scripts/measure/play-pacing.mjs [--dist dist] [--seed 20261218] [--cpu 4] [--out reports/play-pacing.json]
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { quantile, round } from "../lib/battle-perf-stats.mjs";
import { loadPlaywright, serveDist } from "./perf-audit.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../..");
const args = process.argv.slice(2);
const flag = (name, fallback) => { const index = args.indexOf(name); return index >= 0 ? args[index + 1] : fallback; };
const OPTIONS = {
  dist: resolve(flag("--dist", join(ROOT, "dist"))),
  seed: Number(flag("--seed", 20261218)),
  cpu: Number(flag("--cpu", 4)),
  out: flag("--out", join(ROOT, "reports/play-pacing.json")),
  // Also checks each hand pick's own frame (aria-pressed and focus at once, the standing card a frame later, nothing
  // around it moving). It reads layout in the frame, so its tap timings are not the ones to report.
  checkFan: args.includes("--check-fan"),
};
const BOUT_LIMIT_MS = 20 * 60_000;
const STEP_LIMIT = 1500;
const RESULT_TEXT = /Incident Report|K\.O\. Poster/;

/** In the page, before the app (one self-contained function: Playwright sends only its source): seeded randomness, Event
 * Timing by interaction, the dock's wait state over time and, with --check-fan, each hand pick's frames. */
function instruments({ seed, checkFan }) {
  let state = seed >>> 0;
  Math.random = () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; };
  const pacing = { interactions: new Map(), waits: [], label: null };
  window.__pacing = pacing;
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      if (!entry.interactionId) continue;
      const known = pacing.interactions.get(entry.interactionId);
      pacing.interactions.set(entry.interactionId, { duration: Math.max(entry.duration, known?.duration ?? 0), label: known?.label ?? pacing.label });
    }
  }).observe({ type: "event", durationThreshold: 16, buffered: true });
  let since = null;
  const watch = () => {
    const waiting = Boolean(document.querySelector(".pm-decision.is-wait"));
    if (waiting && since === null) since = performance.now();
    if (!waiting && since !== null) { pacing.waits.push(performance.now() - since); since = null; }
    requestAnimationFrame(watch);
  };
  requestAnimationFrame(watch);
  if (checkFan) watchPicks(pacing);

  /** For each tap on a hand card: what its first frame showed, and how many frames later the standing card stood. */
  function watchPicks(pacing) {
    pacing.picks = [];
    document.addEventListener("click", (event) => {
      const card = event.target instanceof Element ? event.target.closest(".pm-slot .pm-card") : null;
      if (!card || card.getAttribute("aria-pressed") === "true") return;
      const around = () => [card.closest("ol"), document.querySelector(".pm-dock")].map((element) => Math.round(element?.getBoundingClientRect().top ?? -1));
      requestAnimationFrame(() => {
        const first = { pressed: card.getAttribute("aria-pressed") === "true", focused: document.activeElement === card, standing: Boolean(document.querySelector(".pm-stand")), around: around() };
        let frames = 0;
        const wait = () => {
          frames += 1;
          if (document.querySelector(".pm-stand") || frames > 60) pacing.picks.push({ ...first, standsAfter: frames, aroundAfter: around() });
          else requestAnimationFrame(wait);
        };
        requestAnimationFrame(wait);
      });
    }, true);
  }
}

/** A step that may find nothing to do (a sheet closed itself, a button went away): whether it happened. */
const attempt = (promise) => promise.then(() => true, () => false);

async function tap(page, locator, label) {
  await page.evaluate((name) => { window.__pacing.label = name; }, label);
  return attempt(locator.click({ timeout: 4000 }));
}

/** One decision by the scripted player; returns what it did, or null when it is the opponent's turn. */
async function step(page) {
  const choice = page.locator(".qd-choice__zones button:enabled, .qd-choice__options button:enabled").first();
  if (await choice.count()) return (await tap(page, choice, "choice")) && "choice";
  const sheet = page.locator("dialog[open] button:enabled").last();
  if (await sheet.count()) {
    const kind = (await page.locator("dialog[open]").last().getAttribute("class"))?.split(" ")[0] ?? "dialog";
    return (await tap(page, sheet, `sheet: ${kind}`)) && `sheet ${kind}`;
  }
  if (await page.locator(".pm-decision.is-wait").count()) return null;
  const stand = page.locator(".pm-stand.is-playable .pm-stand-card");
  if (await stand.count()) return (await tap(page, stand.first(), "play card")) && "play";
  const card = page.locator(".pm-slot.is-playable .pm-card");
  if (await card.count()) return (await tap(page, card.first(), "pick card")) && "pick";
  const dock = page.locator(".pm-dock-buttons button:enabled").first();
  if (await dock.count()) {
    const id = ((await dock.getAttribute("data-tour")) ?? "dock").replace(/^dock-/, "");
    return (await tap(page, dock, `dock: ${id}`)) && `dock ${id}`;
  }
  return null;
}

async function playBout(browser) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, serviceWorkers: "block", ignoreHTTPSErrors: true });
  await context.addInitScript(instruments, { seed: OPTIONS.seed, checkFan: OPTIONS.checkFan });
  const page = await context.newPage();
  page.setDefaultTimeout(60_000);
  const cdp = await context.newCDPSession(page);
  const server = await serveDist(OPTIONS.dist, { http2: true });
  try {
    await page.goto(`${server.origin}${server.base}#play`);
    const normally = page.getByRole("button", { name: "Play normally" });
    if (await attempt(normally.waitFor({ state: "visible", timeout: 8000 }))) await normally.click();
    await page.getByRole("button", { name: /Start duel/ }).first().click();
    await page.locator(".face-off-go:not([aria-busy])").waitFor();
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: OPTIONS.cpu });
    await page.evaluate(() => { window.__pacing.interactions.clear(); window.__pacing.waits.length = 0; });
    const started = Date.now();
    await page.locator(".face-off-go").click();
    // The result sheet (app/result/match-result.tsx) by its own paper mat, else by the words on its tiles.
    const result = page.locator("dialog[open]:has(.mr-mat)").or(page.locator("dialog[open]").filter({ hasText: RESULT_TEXT })).first();
    const actions = {};
    for (let count = 0; count < STEP_LIMIT && !(await result.isVisible()); count += 1) {
      if (Date.now() - started > BOUT_LIMIT_MS) throw new Error("the bout did not reach its result");
      const did = await step(page);
      if (did) actions[did] = (actions[did] ?? 0) + 1;
      await page.waitForTimeout(did ? 120 : 250);
    }
    const boutMs = Date.now() - started;
    const { interactions, waits, rounds, picks } = await page.evaluate(() => ({ interactions: [...window.__pacing.interactions.values()], waits: window.__pacing.waits, rounds: document.querySelector(".pm-decision-owner small")?.textContent ?? "", picks: window.__pacing.picks }));
    return { boutMs, actions, interactions, waits, rounds, picks };
  } finally {
    await context.close();
    server.close();
  }
}

/** The fan's contract for a pick (docs/decisions/speed-battle.md, B22): the pick answers in its own frame. */
function reportPicks(picks) {
  const count = (test) => picks.filter(test).length;
  const shifts = picks.map((pick) => pick.around.map((top, index) => pick.aroundAfter[index] - top)).filter((shift) => shift.some(Boolean));
  const moved = shifts.length;
  if (moved) console.log(`Shifts (fan top, dock top), px: ${shifts.map((shift) => shift.join("/")).join(" ")}`);
  console.log(`\nHand picks checked: ${picks.length}. Pressed in the first frame: ${count((pick) => pick.pressed)}; focused: ${count((pick) => pick.focused)}; standing card already up: ${count((pick) => pick.standing)}; up within 2 frames: ${count((pick) => pick.standsAfter <= 2)}; fan or dock moved when it stood: ${moved}.`);
}

const summary = (values) => ({ n: values.length, p50: round(quantile(values, 0.5)), p95: round(quantile(values, 0.95)), max: round(Math.max(0, ...values)) });

function report({ boutMs, actions, interactions, waits, rounds, picks }) {
  const byLabel = {};
  for (const { duration, label } of interactions) (byLabel[label ?? "other"] ??= []).push(duration);
  console.log(`\nScripted hand-played Quick Duel (390x844, CPU ${OPTIONS.cpu}x, seed ${OPTIONS.seed}): ${round(boutMs / 1000)} s to the result (${rounds.trim()}).`);
  console.log(`Actions: ${Object.entries(actions).map(([kind, n]) => `${kind} ${n}`).join(", ")}.`);
  console.log("\n| Tap → first feedback (Event Timing) | taps | p50 ms | p95 ms | max ms |\n|---|---:|---:|---:|---:|");
  for (const [label, values] of Object.entries(byLabel).sort()) { const s = summary(values); console.log(`| ${label} | ${s.n} | ${s.p50} | ${s.p95} | ${s.max} |`); }
  const turns = summary(waits.filter((ms) => ms > 150));
  console.log(`\nOpponent turns (dock waiting): ${turns.n}, p50 ${round(turns.p50 / 1000, 2)} s, p95 ${round(turns.p95 / 1000, 2)} s, max ${round(turns.max / 1000, 2)} s; ${round(waits.reduce((sum, ms) => sum + ms, 0) / 1000)} s in all.`);
  if (picks) reportPicks(picks);
  return { byLabel: Object.fromEntries(Object.entries(byLabel).map(([label, values]) => [label, summary(values)])), opponentTurns: turns };
}

const { chromium } = loadPlaywright();
const browser = await chromium.launch();
try {
  const run = await playBout(browser);
  const summaryData = report(run);
  mkdirSync(dirname(OPTIONS.out), { recursive: true });
  writeFileSync(OPTIONS.out, `${JSON.stringify({ measuredAt: new Date().toISOString(), options: { seed: OPTIONS.seed, cpu: OPTIONS.cpu }, ...run, summary: summaryData }, null, 2)}\n`);
} finally {
  await browser.close();
}
