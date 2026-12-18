#!/usr/bin/env node
// Load budgets for the built site (docs/performance-audit.md). Runs after `vite build` (npm run build), so a change that
// drags the card databases or the rules runtime back into the shell, or bloats a Story route, fails CI.
//
//   node scripts/check/check-bundle-budget.mjs [dist]            check the budgets (exit 1 on a breach)
//   node scripts/check/check-bundle-budget.mjs [dist] --report   also list every chunk with its sizes (Markdown)
//
// "The shell" is what every page downloads before anything renders: index.html's entry script, every module it
// imports statically (the modulepreload list), and the stylesheets index.html links. Home renders from the shell
// alone, so the shell is Home's first-paint JS. Sizes are gzip -9, what GitHub Pages sends.
// The whole published site has a size guard too, well under Pages' 1 GB cap (docs/decisions/sprites-mat-avif-twins.md).
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

export const BUDGETS = {
  /** Home's first-paint JavaScript, gzip. See docs/performance-audit.md for the arithmetic behind the number. */
  shellJsGzip: 250 * 1024,
  /** Home's first-paint CSS, gzip. */
  shellCssGzip: 130 * 1024,
  /** No single file in the shell may be bigger than this (raw): a sign a database was inlined. */
  shellFileRaw: 700 * 1024,
  /** The whole published site, raw. Pages caps a site at 1 GB; this trips first so the next big jump is seen. */
  siteRaw: 600 * 1024 * 1024,
};

/**
 * Story Mode's routes, each loaded lazily on top of the shell (docs/story-mode-v2-plan.md, M4). A route is the static
 * closure of its lazy entry chunk, minus the shell and minus the routes listed in `after` (already downloaded on the
 * way in). `forbid` names the FORBIDDEN databases a route must not carry: the board paints from the card faces built
 * at build time (vite.config.ts `virtual:saga-cards`), without a card database, the rules runtime, the structured
 * effects or the rulebook. Ringside plays the bout, so it carries all of them.
 */
export const STORY_ROUTES = [
  { name: "Story board", entry: "story-home", after: [], jsGzip: 240 * 1024, cssGzip: 40 * 1024, forbid: ["sourceRulesVersion", "triggerLabel", "resolver", "meaning"] },
  { name: "Story Ringside", entry: "story-watch", after: ["story-home"], jsGzip: 575 * 1024, cssGzip: 20 * 1024, forbid: [] },
  { name: "Story Arc Ledger", entry: "story-ledger", after: ["story-home"], jsGzip: 32 * 1024, cssGzip: 10 * 1024, forbid: ["sourceRulesVersion", "triggerLabel", "resolver", "meaning"] },
];

/**
 * Databases that must never be in the shell, recognised by a key every record carries. A slim index of the same cards
 * holds a handful of these words at most; the full data repeats them once per card.
 */
export const FORBIDDEN = [
  { name: "the base card catalog (app/data/cards.json)", marker: "sourceRulesVersion", limit: 20 },
  { name: "the Second Printing rules runtime (content/editions/second-printing/runtime.json)", marker: "triggerLabel", limit: 50 },
  { name: "the structured card effects (app/data/card-effects.json)", marker: "resolver", limit: 200 },
  { name: "the rulebook (app/data/rules.json)", marker: "meaning", limit: 40 },
];

const STATIC_IMPORT = /(?:import|export)\s*(?:[\w${}\s,*]*?\s*from\s*)?["'](\.\/[^"']+\.js)["']/g;

/** Static import closure of `start` (asset file names under assets/). */
export function staticClosure(start, readAsset) {
  const seen = new Set();
  const queue = [...start];
  while (queue.length) {
    const file = queue.pop();
    if (seen.has(file)) continue;
    seen.add(file);
    for (const match of readAsset(file).matchAll(STATIC_IMPORT)) queue.push(match[1].slice(2));
  }
  return [...seen];
}

/** The shell's files, from the built index.html. */
export function shellFiles(html, readAsset) {
  const attr = (pattern) => [...html.matchAll(pattern)].map((match) => match[1].split("/assets/").at(-1));
  const entry = attr(/<script[^>]+type="module"[^>]+src="([^"]+\.js)"/g);
  const preload = attr(/<link[^>]+rel="modulepreload"[^>]+href="([^"]+\.js)"/g);
  const css = attr(/<link[^>]+rel="stylesheet"[^>]+href="([^"]+\.css)"/g);
  return { js: staticClosure([...entry, ...preload], readAsset).sort(), css: css.sort() };
}

export const occurrences = (text, word) => text.split(word).length - 1;

/** Every breach of the budgets, as sentences (empty when the build is within budget). */
export function checkShell({ js, css }, readAsset) {
  const size = (file) => { const text = readAsset(file); return { raw: Buffer.byteLength(text), gzip: gzipSync(text, { level: 9 }).length }; };
  const problems = [];
  const jsGzip = js.reduce((sum, file) => sum + size(file).gzip, 0);
  const cssGzip = css.reduce((sum, file) => sum + size(file).gzip, 0);
  if (jsGzip > BUDGETS.shellJsGzip) problems.push(`Home's first-paint JS is ${kb(jsGzip)} gzip, over the ${kb(BUDGETS.shellJsGzip)} budget.`);
  if (cssGzip > BUDGETS.shellCssGzip) problems.push(`Home's first-paint CSS is ${kb(cssGzip)} gzip, over the ${kb(BUDGETS.shellCssGzip)} budget.`);
  for (const file of js) {
    const text = readAsset(file);
    if (Buffer.byteLength(text) > BUDGETS.shellFileRaw) problems.push(`${file} is ${kb(Buffer.byteLength(text))} raw, over the ${kb(BUDGETS.shellFileRaw)} limit for one shell file.`);
    for (const rule of FORBIDDEN) {
      if (occurrences(text, rule.marker) >= rule.limit) problems.push(`${file} carries ${rule.name}; load it lazily where it is shown.`);
    }
  }
  return { jsGzip, cssGzip, problems };
}

/** A chunk's name without its content hash ("story-home-Bd43_KA4.js" → "story-home"). */
export const chunkName = (file) => file.replace(/-[\w-]{8}\.(?:js|css)$/, "");

/**
 * The files a lazy route adds: its entry chunk's static closure, minus `loaded` (files already downloaded). A chunk's
 * stylesheet shares its name, so the route's CSS is every stylesheet named after one of its chunks.
 */
export function routeFiles(entry, assets, readAsset, loaded = []) {
  const start = assets.filter((file) => file.endsWith(".js") && chunkName(file) === entry);
  if (!start.length) return null;
  const js = staticClosure(start, readAsset).filter((file) => !loaded.includes(file)).sort();
  const names = new Set(js.map(chunkName));
  const css = assets.filter((file) => file.endsWith(".css") && names.has(chunkName(file)) && !loaded.includes(file)).sort();
  return { js, css };
}

/** Every breach of a Story route's budgets, as sentences. */
export function checkRoute(route, files, readAsset) {
  if (!files) return { jsGzip: 0, cssGzip: 0, problems: [`${route.name}: no chunk named ${route.entry} in the build; update STORY_ROUTES.`] };
  const gzip = (file) => gzipSync(readAsset(file), { level: 9 }).length;
  const jsGzip = files.js.reduce((sum, file) => sum + gzip(file), 0);
  const cssGzip = files.css.reduce((sum, file) => sum + gzip(file), 0);
  const problems = [];
  if (jsGzip > route.jsGzip) problems.push(`${route.name} adds ${kb(jsGzip)} of JS gzip, over its ${kb(route.jsGzip)} budget.`);
  if (cssGzip > route.cssGzip) problems.push(`${route.name} adds ${kb(cssGzip)} of CSS gzip, over its ${kb(route.cssGzip)} budget.`);
  const rules = FORBIDDEN.filter((rule) => route.forbid.includes(rule.marker));
  for (const file of files.js) {
    for (const rule of rules) {
      if (occurrences(readAsset(file), rule.marker) >= rule.limit) problems.push(`${route.name}: ${file} carries ${rule.name}; load it when a bout starts.`);
    }
  }
  return { jsGzip, cssGzip, problems };
}

/** Check every Story route against the shell it loads on top of. */
export function checkStoryRoutes(shell, assets, readAsset, routes = STORY_ROUTES) {
  const shellLoaded = [...shell.js, ...shell.css];
  const closures = new Map(routes.map((route) => [route.entry, routeFiles(route.entry, assets, readAsset, shellLoaded)]));
  return routes.map((route) => {
    const before = route.after.flatMap((entry) => { const files = closures.get(entry); return files ? [...files.js, ...files.css] : []; });
    const files = routeFiles(route.entry, assets, readAsset, [...shellLoaded, ...before]);
    return { route, files, ...checkRoute(route, files, readAsset) };
  });
}

const kb = (bytes) => `${(bytes / 1024).toFixed(1)} KB`;
const mb = (bytes) => `${(bytes / 1024 / 1024).toFixed(1)} MB`;

/** Bytes of every file under `dir`, the site Pages publishes. */
export function siteBytes(dir) {
  return readdirSync(dir, { withFileTypes: true }).reduce((sum, entry) => {
    const path = join(dir, entry.name);
    return sum + (entry.isDirectory() ? siteBytes(path) : statSync(path).size);
  }, 0);
}

/** A breach of the whole-site guard, as a sentence (empty when within it). */
export function checkSite(bytes) {
  return bytes > BUDGETS.siteRaw ? [`The published site is ${mb(bytes)}, over the ${BUDGETS.siteRaw / 1024 / 1024} MB guard (Pages caps a site at 1 GB).`] : [];
}

function report(dist, shell) {
  const assets = readdirSync(join(dist, "assets")).filter((file) => /\.(js|css)$/.test(file));
  const rows = assets.map((file) => {
    const body = readFileSync(join(dist, "assets", file));
    return { file, raw: body.length, gzip: gzipSync(body, { level: 9 }).length, shell: shell.js.includes(file) || shell.css.includes(file) };
  }).sort((a, b) => b.raw - a.raw);
  const lines = ["| Chunk | Raw | Gzip | In the shell |", "|---|---:|---:|:---:|"];
  for (const row of rows) lines.push(`| \`${row.file}\` | ${kb(row.raw)} | ${kb(row.gzip)} | ${row.shell ? "yes" : ""} |`);
  const total = rows.reduce((sum, row) => ({ raw: sum.raw + row.raw, gzip: sum.gzip + row.gzip }), { raw: 0, gzip: 0 });
  lines.push(`| **${rows.length} files** | **${kb(total.raw)}** | **${kb(total.gzip)}** | |`);
  return lines.join("\n");
}

function main() {
  const args = process.argv.slice(2);
  const dist = args.find((arg) => !arg.startsWith("--")) ?? "dist";
  if (!existsSync(join(dist, "index.html"))) { console.error(`No build in ${dist}: run vite build first.`); process.exit(1); }
  const readAsset = (file) => readFileSync(join(dist, "assets", file), "utf8");
  const shell = shellFiles(readFileSync(join(dist, "index.html"), "utf8"), readAsset);
  if (args.includes("--report")) console.log(`${report(dist, shell)}\n`);
  const { jsGzip, cssGzip, problems } = checkShell(shell, readAsset);
  console.log(`Shell (Home's first paint): ${shell.js.length} JS files, ${kb(jsGzip)} gzip (budget ${kb(BUDGETS.shellJsGzip)}); CSS ${kb(cssGzip)} gzip (budget ${kb(BUDGETS.shellCssGzip)}).`);
  const site = siteBytes(dist);
  console.log(`Published site: ${mb(site)} (guard ${mb(BUDGETS.siteRaw)}).`);
  problems.push(...checkSite(site));
  const assets = readdirSync(join(dist, "assets"));
  for (const result of checkStoryRoutes(shell, assets, readAsset)) {
    console.log(`${result.route.name}: ${result.files?.js.length ?? 0} more JS files, ${kb(result.jsGzip)} gzip (budget ${kb(result.route.jsGzip)}); CSS ${kb(result.cssGzip)} gzip (budget ${kb(result.route.cssGzip)}).`);
    problems.push(...result.problems);
  }
  if (problems.length) {
    for (const problem of problems) console.error(`  ✗ ${problem}`);
    process.exit(1);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
