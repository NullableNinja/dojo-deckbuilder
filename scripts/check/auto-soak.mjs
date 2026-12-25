#!/usr/bin/env node
// The nightly Auto soak (docs/decisions/soak/auto-soak.md, .github/workflows/auto-soak.yml): the owner plays mostly on
// Auto, so this plays on Auto through the real UI, from the built site, on a 390x844 phone, and fails only on real
// problems: a page error, no visible progress for more than 60 s, focus left on <body> at a stop, or a stop that never
// resolves (scripts/check/auto-soak-driver.mjs). What it plays is scripts/check/auto-soak-scenarios.mjs. Seeded: each
// night plays one of its variants (run seed, page seed, day) chosen by the date; `--variant` replays any of them.
//
//   npm run build && npm run soak:auto
//   npm run soak:auto -- --part story-act-ii   one part of the nightly run (one Story act, or ladder-mat)
//   npm run soak:auto -- --parts             the parts, as JSON for the workflow's matrix, and nothing played
//   npm run soak:auto -- --only ladder,daily   scenarios whose name contains one of the words (case ignored)
//   npm run soak:auto -- --variant 1         a given variant (default: tonight's, by the UTC date)
//   npm run soak:auto -- --out soak --verbose
// Writes <out>/summary.md (each scenario's time, stops and failures) and a screenshot of every failure; exit 1 on any.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { loadPlaywright, serveDist } from "../measure/perf-audit.mjs";
import { playOnAuto } from "./auto-soak-driver.mjs";
import { SOAK_VARIANTS, soakParts, soakScenarios, variantIndexFor } from "./auto-soak-scenarios.mjs";
import { touchPage } from "./story-auto-fixture.mjs";

const LOAD_MS = 30_000;
/** Each part's own ceiling (the workflow plays one job per part): with install and build, a job stays inside 45 minutes. */
const TOTAL_LIMIT_MS = 36 * 60_000;

function parseArgs(argv) {
  const opts = { out: "soak", only: null, part: null, parts: false, verbose: false, dist: "dist", variant: variantIndexFor(new Date()) };
  for (let at = 0; at < argv.length; at += 1) {
    const arg = argv[at];
    if (arg === "--out") opts.out = argv[++at];
    else if (arg === "--only") opts.only = argv[++at].toLowerCase().split(",");
    else if (arg === "--part") opts.part = argv[++at];
    else if (arg === "--parts") opts.parts = true;
    else if (arg === "--dist") opts.dist = argv[++at];
    else if (arg === "--verbose") opts.verbose = true;
    else if (arg === "--variant") opts.variant = Number(argv[++at]);
    else throw new Error(`Unknown option ${arg}`);
  }
  if (!SOAK_VARIANTS[opts.variant]) throw new Error(`--variant is one of 0 to ${SOAK_VARIANTS.length - 1}`);
  const keys = soakParts(SOAK_VARIANTS[opts.variant]).map((part) => part.key);
  if (opts.part && !keys.includes(opts.part)) throw new Error(`--part is one of ${keys.join(", ")}`);
  return opts;
}

/** One scenario in a fresh phone context: seed, open, start Auto, play to the end; screenshots of any failure. */
async function playScenario(browser, server, scenario, opts, variant) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: "reduce", serviceWorkers: "block" });
  await context.clock.setSystemTime(new Date(variant.day));
  await scenario.seed(context);
  const page = await context.newPage();
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(`page error: ${String(error.message ?? error).split("\n")[0]}`));
  const log = opts.verbose ? (line) => console.log(line) : () => {};
  let run;
  try {
    await page.goto(`${server.origin}${server.base}${scenario.hash}`);
    await page.waitForFunction(() => { const stage = document.querySelector(".view-stage"); return stage && !stage.querySelector(".mat-loading") && (stage.textContent ?? "").trim().length > 40; }, null, { timeout: LOAD_MS });
    await touchPage(page);
    await scenario.start(page);
    run = await playOnAuto(page, { done: scenario.done, answers: scenario.answers, limitMs: scenario.limitMs, log });
  } catch (error) {
    run = { ms: 0, stops: 0, answered: {}, failures: [`could not play: ${String(error.message ?? error).split("\n")[0]}`] };
  }
  run.failures.push(...pageErrors);
  run.shots = [];
  if (run.failures.length) {
    const shot = `${scenario.name.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.png`;
    await page.screenshot({ path: join(opts.out, shot) }).then(() => run.shots.push(shot), (error) => run.failures.push(`no screenshot: ${error.message}`));
  }
  await context.close();
  return { name: scenario.name, ...run };
}

function summary(results, totalMs, variant, index, title) {
  const failed = results.filter((result) => result.failures.length);
  const lines = [
    title ? `# Nightly Auto soak: ${title}` : "# Nightly Auto soak", "",
    `${results.length} scenarios on a 390x844 phone, ${failed.length ? `**${failed.length} failed**` : "all clear"}, in ${(totalMs / 60_000).toFixed(1)} min.`,
    `Variant ${index}: Story run seed ${variant.seed}, page seed ${variant.random}, day ${variant.day} (replay with \`--variant ${index}\`).`, "",
    "| Scenario | Time | Stops answered | Result |", "|---|---:|---:|---|",
    ...results.map((result) => `| ${result.name} | ${(result.ms / 1000).toFixed(0)} s | ${result.stops} | ${result.failures.length ? "FAIL" : "ok"} |`),
  ];
  for (const result of failed) lines.push("", `## ${result.name}`, "", ...result.failures.map((failure) => `- ${failure}`), ...result.shots.map((shot) => `- screenshot: ${shot}`));
  return lines.join("\n") + "\n";
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const variant = SOAK_VARIANTS[opts.variant];
  if (opts.parts) { console.log(JSON.stringify(soakParts(variant))); return; }
  mkdirSync(opts.out, { recursive: true });
  const scenarios = soakScenarios(variant)
    .filter((scenario) => !opts.part || scenario.part.key === opts.part)
    .filter((scenario) => !opts.only || opts.only.some((word) => scenario.name.toLowerCase().includes(word)));
  // Nothing to play (a mistyped --only) is never "all clear".
  if (!scenarios.length) throw new Error(`no scenario to play${opts.only ? ` matches --only ${opts.only.join(",")}` : ""}`);
  const title = [opts.part && soakParts(variant).find((part) => part.key === opts.part).name, opts.only?.join(", ")].filter(Boolean).join(": ");
  const server = await serveDist(opts.dist);
  const browser = await loadPlaywright().chromium.launch();
  const started = Date.now();
  const results = [];
  try {
    for (const scenario of scenarios) {
      if (Date.now() - started > TOTAL_LIMIT_MS) { results.push({ name: scenario.name, ms: 0, stops: 0, failures: ["not played: the soak ran out of its 36 min"], shots: [] }); continue; }
      const result = await playScenario(browser, server, scenario, opts, variant);
      results.push(result);
      console.log(`${result.failures.length ? "FAIL" : "ok  "} ${result.name}: ${(result.ms / 1000).toFixed(0)} s, ${result.stops} stops${result.failures.length ? `\n     ${result.failures.join("\n     ")}` : ""}`);
    }
  } finally {
    await browser.close();
    server.close();
  }
  const text = summary(results, Date.now() - started, variant, opts.variant, title);
  writeFileSync(join(opts.out, "summary.md"), text);
  console.log(`\n${text}`);
  if (results.some((result) => result.failures.length)) process.exitCode = 1;
}

await main();
