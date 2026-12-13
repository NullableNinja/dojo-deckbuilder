#!/usr/bin/env node
// Code health ratchet (cleanup wave 0h). Dependency-free: a small lexer, no parser.
//
// Measures the source tree and compares it with the committed baseline (code-health.baseline.json). It fails only
// when a number gets WORSE than the baseline, so the code can only stay as it is or get cleaner:
//   - big files: files over FILE_LINE_LIMIT lines, and the total lines they run over the limit;
//   - long functions: block-bodied functions over FUNCTION_LINE_LIMIT lines, and their total excess lines;
//   - silent catches: `catch` blocks and `.catch(...)` handlers that swallow the error (no rethrow, no use of the
//     error, no console call);
//   - circular imports: groups of modules that import each other through static, non-type imports;
//   - broken imports: relative imports of a module that no longer exists (a deleted or renamed file);
//   - First Printing leftovers: mentions of "first printing" / FIRST_PRINTING in code and canonical content;
//   - Merit grants outside fileResult: app code that pays Merit by calling the career store's or the economy's payers
//     directly instead of the one reward door, careerStore.fileResult (app/career/career.ts). New ones fail.
//
// The gate compares totals, not per-file numbers, so moving or renaming a folder never fails it; the per-file table
// is printed to show where a regression came from.
//
//   npm run health                  check against the baseline (exit 1 if anything got worse)
//   npm run health -- --update      re-record the baseline (after a cleanup lowered the numbers)
//   npm run health -- --json        print the full measurement as JSON
import { readdirSync, readFileSync, statSync, writeFileSync, existsSync } from "node:fs";
import { dirname, extname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const BASELINE_PATH = join(ROOT, "code-health.baseline.json");
const CODE_ROOTS = ["app", "engine", "src", "scripts", "tests", "desktop"];
const CONTENT_ROOTS = ["content"];
const CODE_EXTENSIONS = new Set([".ts", ".tsx", ".mjs", ".js", ".cjs"]);
const SKIPPED_DIRECTORIES = new Set(["node_modules", "dist", ".git"]);
const RESOLVE_EXTENSIONS = ["", ".ts", ".tsx", ".mjs", ".js", ".cjs", ".json", "/index.ts", "/index.tsx", "/index.mjs", "/index.js"];
export const FILE_LINE_LIMIT = 500;
export const FUNCTION_LINE_LIMIT = 60;
const FIRST_PRINTING_PATTERN = /first[-_ ]?printing/gi;
/** Calls that pay Merit without the reward door (careerStore.fileResult); only the career module itself may make them. */
const MERIT_GRANT_PATTERN = /\.(?:recordMatch|recordFieldTestRun|recordSparringSheet|recordWeeklyBoss|recordContract|recordPunchCard|grantRewards|applyMatchResult|applyFieldTestRun|applySparringSheet|applyWeeklyBoss|applyJobBoard|applyPunchCard)\s*\(/g;
const MERIT_GRANT_ROOTS = ["app/", "src/"];
const REWARD_DOOR = "app/career/career.ts";
const CONTROL_KEYWORDS = new Set(["if", "for", "while", "switch", "catch", "with", "return", "typeof", "await", "yield", "in", "of", "new", "delete", "void"]);
const METRIC_LABELS = {
  bigFiles: `files over ${FILE_LINE_LIMIT} lines`,
  bigFileExcessLines: `lines over the ${FILE_LINE_LIMIT}-line file limit`,
  longFunctions: `functions over ${FUNCTION_LINE_LIMIT} lines`,
  longFunctionExcessLines: `lines over the ${FUNCTION_LINE_LIMIT}-line function limit`,
  silentCatches: "silent catches",
  circularGroups: "circular import groups",
  filesInCycles: "files in circular imports",
  brokenImports: "imports of missing modules",
  firstPrintingLeftovers: "First Printing leftovers",
  meritGrants: "Merit grants outside fileResult",
};

// ---------------------------------------------------------------------------------------------------------------
// Lexing: blank out comments and the insides of strings, templates and regexes, keeping every offset and newline,
// so the rest of the script can search plain code with regular expressions.

const REGEX_PRECEDERS = new Set([..."(,=:[!&|?{};+-*%<>~^"]);
const REGEX_KEYWORDS = /\b(return|typeof|case|do|else|in|of|void|yield|await|delete|throw)\s*$/;

/** The file's code with comment, string, template and regex contents replaced by spaces (newlines kept). */
export function blankNonCode(source) {
  const out = source.split("");
  const blank = (from, to) => { for (let index = from; index < to; index += 1) if (out[index] !== "\n") out[index] = " "; };
  const templateDepths = [];
  let braceDepth = 0;
  let index = 0;
  while (index < source.length) {
    const char = source[index];
    const next = source[index + 1];
    if (char === "/" && next === "/" && !inJsxText(source, index)) { const end = lineEnd(source, index); blank(index, end); index = end; continue; }
    if (char === "/" && next === "*") { const end = source.indexOf("*/", index + 2); const stop = end < 0 ? source.length : end + 2; blank(index, stop); index = stop; continue; }
    if (char === "'" || char === "\"") { const end = quotedEnd(source, index, char); if (end > 0) { blank(index + 1, end); index = end + 1; continue; } index += 1; continue; }
    if (char === "`") { index = templateEnd(source, index + 1, blank, templateDepths, braceDepth); continue; }
    if (char === "}" && templateDepths.length && templateDepths.at(-1) === braceDepth) {
      templateDepths.pop();
      index = templateEnd(source, index + 1, blank, templateDepths, braceDepth);
      continue;
    }
    if (char === "{") braceDepth += 1;
    if (char === "}") braceDepth -= 1;
    if (char === "/" && startsRegex(source, index)) { const end = regexEnd(source, index); if (end > 0) { blank(index + 1, end); index = end + 1; continue; } }
    index += 1;
  }
  return out.join("");
}

/** `//` in JSX prose ("Paper-Fu // Deckbuilder</b>") is text, not a comment: a closing tag follows on its line. */
function inJsxText(source, slashes) {
  const before = source[previousCodeIndex(source, slashes - 1)];
  return /[\w.,·]/.test(before ?? "") && source.slice(slashes, lineEnd(source, slashes)).includes("</");
}

function lineEnd(source, from) { const end = source.indexOf("\n", from); return end < 0 ? source.length : end; }

/** A JS string cannot span a line, so a quote with no partner on its line is text (JSX prose such as "don't"). */
function quotedEnd(source, start, quote) {
  for (let index = start + 1; index < source.length; index += 1) {
    const char = source[index];
    if (char === "\\") { index += 1; continue; }
    if (char === quote) return index;
    if (char === "\n") return -1;
  }
  return -1;
}

/** Blank a template's text up to its end or its next `${`; returns where lexing resumes. */
function templateEnd(source, from, blank, templateDepths, braceDepth) {
  for (let index = from; index < source.length; index += 1) {
    const char = source[index];
    if (char === "\\") { index += 1; continue; }
    if (char === "`") { blank(from, index); return index + 1; }
    if (char === "$" && source[index + 1] === "{") { blank(from, index); templateDepths.push(braceDepth); return index + 2; }
  }
  blank(from, source.length);
  return source.length;
}

function startsRegex(source, slash) {
  const after = source[slash + 1];
  if (after === ">" || after === "/" || after === "*" || after === "{") return false;
  let before = slash - 1;
  while (before >= 0 && (source[before] === " " || source[before] === "\t")) before -= 1;
  if (before < 0 || source[before] === "\n") return true;
  if (source[before] === "<") return false; // a JSX closing tag
  if (REGEX_PRECEDERS.has(source[before])) return true;
  return REGEX_KEYWORDS.test(source.slice(Math.max(0, before - 8), before + 1));
}

function regexEnd(source, slash) {
  let inClass = false;
  for (let index = slash + 1; index < source.length; index += 1) {
    const char = source[index];
    if (char === "\\") { index += 1; continue; }
    if (char === "\n") return -1;
    if (char === "[") inClass = true;
    else if (char === "]") inClass = false;
    else if (char === "/" && !inClass) return /^[a-z]*(?:[\s.,;:)\]}]|$)/.test(source.slice(index + 1, index + 12)) ? index : -1;
  }
  return -1;
}

// ---------------------------------------------------------------------------------------------------------------
// Structure: matching braces, functions and catches in blanked code.

/** For every `{` offset, the offset of its matching `}`. */
function matchBraces(code) {
  const partner = new Map();
  const open = [];
  for (let index = 0; index < code.length; index += 1) {
    if (code[index] === "{") open.push(index);
    else if (code[index] === "}" && open.length) partner.set(open.pop(), index);
  }
  return partner;
}

function lineIndex(text) {
  const starts = [0];
  for (let index = 0; index < text.length; index += 1) if (text[index] === "\n") starts.push(index + 1);
  return (offset) => {
    let low = 0, high = starts.length - 1;
    while (low < high) { const middle = (low + high + 1) >> 1; if (starts[middle] <= offset) low = middle; else high = middle - 1; }
    return low + 1;
  };
}

function previousCodeIndex(code, from) {
  let index = from;
  while (index >= 0 && /\s/.test(code[index])) index -= 1;
  return index;
}

function matchingOpenParen(code, close) {
  let depth = 0;
  for (let index = close; index >= 0; index -= 1) {
    if (code[index] === ")") depth += 1;
    else if (code[index] === "(") { depth -= 1; if (depth === 0) return index; }
  }
  return -1;
}

/** The `)` that closes a function's parameters when `{` follows `)` or `): ReturnType`; -1 when there is none. */
function parameterClose(code, brace) {
  const before = previousCodeIndex(code, brace - 1);
  if (code[before] === ")") return before;
  const head = code.slice(Math.max(0, brace - 240), brace);
  const typed = /\)\s*:\s*[\w$.<>[\]|&,\s"'?()]*$/.exec(head);
  if (!typed) return -1;
  return brace - head.length + typed.index;
}

function wordBefore(code, index) {
  let end = previousCodeIndex(code, index - 1);
  if (code[end] === ">") { let depth = 0; for (; end >= 0; end -= 1) { if (code[end] === ">") depth += 1; else if (code[end] === "<" && --depth === 0) break; } end = previousCodeIndex(code, end - 1); }
  let start = end;
  while (start >= 0 && /[\w$]/.test(code[start])) start -= 1;
  return code.slice(start + 1, end + 1);
}

/** Whether the `{` at `brace` opens a function body, and the function's name when it can tell. */
function functionAt(code, brace) {
  const before = previousCodeIndex(code, brace - 1);
  if (code[before] === ">" && code[before - 1] === "=") return { name: arrowName(code, before - 1) };
  const close = parameterClose(code, brace);
  if (close < 0) return null;
  const openParen = matchingOpenParen(code, close);
  if (openParen < 0) return null;
  const word = wordBefore(code, openParen);
  if (!word || CONTROL_KEYWORDS.has(word)) return word ? null : { name: "<anonymous>" };
  if (word === "function") return { name: "<anonymous>" };
  return { name: word };
}

function arrowName(code, arrow) {
  const lineStart = code.lastIndexOf("\n", arrow) + 1;
  const head = code.slice(lineStart, arrow);
  const named = /(?:const|let|var)\s+([\w$]+)|([\w$]+)\s*[:=]\s*(?:async\b)?[^:=]*$/.exec(head);
  return named?.[1] ?? named?.[2] ?? "<arrow>";
}

/** Every block-bodied function longer than FUNCTION_LINE_LIMIT lines (counted from `{` to `}`). */
export function longFunctions(code, braces, lineOf) {
  const found = [];
  for (const [open, close] of braces) {
    const fn = functionAt(code, open);
    if (!fn) continue;
    const lines = lineOf(close) - lineOf(open) + 1;
    if (lines > FUNCTION_LINE_LIMIT) found.push({ name: fn.name, line: lineOf(open), lines });
  }
  return found.sort((a, b) => a.line - b.line);
}

const NOISY_HANDLING = /\bthrow\b|\bconsole\s*\.|\breport\w*\s*\(|\breject\s*\(/;

function swallows(body, binding) {
  if (NOISY_HANDLING.test(body)) return false;
  return !(binding && new RegExp(`\\b${binding.replace(/\$/g, "\\$")}\\b`).test(body));
}

/** `catch` blocks and `.catch(...)` handlers that neither rethrow, nor use the error, nor log it. */
export function silentCatches(code, braces, lineOf) {
  const found = [];
  for (const match of code.matchAll(/\bcatch\s*(?:\(\s*([\w$]*)[^)]*\))?\s*\{/g)) {
    if (code[match.index - 1] === ".") continue;
    const open = match.index + match[0].length - 1;
    const body = code.slice(open + 1, braces.get(open) ?? open);
    if (swallows(body, match[1])) found.push({ line: lineOf(match.index), kind: "catch" });
  }
  for (const match of code.matchAll(/\.catch\s*\(/g)) {
    const openParen = match.index + match[0].length - 1;
    const handler = code.slice(openParen + 1, closingParen(code, openParen));
    const arrow = /^\s*(?:async\s*)?(?:\(\s*([\w$]*)[^)]*\)|([\w$]+))\s*=>/.exec(handler);
    if (!arrow) continue;
    if (swallows(handler.slice(arrow[0].length), arrow[1] || arrow[2])) found.push({ line: lineOf(match.index), kind: ".catch" });
  }
  return found.sort((a, b) => a.line - b.line);
}

function closingParen(code, open) {
  let depth = 0;
  for (let index = open; index < code.length; index += 1) {
    if (code[index] === "(") depth += 1;
    else if (code[index] === ")" && --depth === 0) return index;
  }
  return code.length;
}

// ---------------------------------------------------------------------------------------------------------------
// Imports: relative specifiers, read from the original text where the blanked code shows an import.

/** Relative imports in a file: { specifier, runtime } (runtime = a static, non-type import that loads the module). */
export function relativeImports(source, code) {
  const found = [];
  const take = (quoteIndex, runtime) => {
    const end = source.indexOf(source[quoteIndex], quoteIndex + 1);
    const specifier = source.slice(quoteIndex + 1, end);
    if (specifier.startsWith(".")) found.push({ specifier, runtime });
  };
  for (const match of code.matchAll(/\b(import|export)\b(\s+type\b)?([^;'"`()]*?)\bfrom\s*(['"])/g)) {
    const typeOnly = Boolean(match[2]) || /^\s*\{\s*(type\s+[\w$]+\s*(as\s+[\w$]+\s*)?,?\s*)+\}\s*$/.test(match[3]);
    take(match.index + match[0].length - 1, !typeOnly);
  }
  for (const match of code.matchAll(/\bimport\s*(['"])/g)) take(match.index + match[0].length - 1, true);
  for (const match of code.matchAll(/\b(?:import|require)\s*\(\s*(['"])/g)) {
    if (code[match.index - 1] === ".") continue;
    take(match.index + match[0].length - 1, match[0].startsWith("require"));
  }
  return found;
}

function resolveImport(fromFile, specifier) {
  const bare = specifier.replace(/[?#].*$/, "");
  const base = resolve(dirname(fromFile), bare);
  const candidates = RESOLVE_EXTENSIONS.map((extension) => base + extension);
  if (bare.endsWith(".js")) candidates.push(base.replace(/\.js$/, ".ts"), base.replace(/\.js$/, ".tsx"));
  return candidates.find((candidate) => existsSync(candidate) && statSync(candidate).isFile()) ?? null;
}

/** Strongly connected groups (size > 1, or a module importing itself) of the runtime import graph (Tarjan). */
export function importCycles(graph) {
  let counter = 0;
  const order = new Map(), low = new Map(), stack = [], onStack = new Set(), groups = [];
  const visit = (node) => {
    order.set(node, counter); low.set(node, counter); counter += 1;
    stack.push(node); onStack.add(node);
    for (const next of graph.get(node) ?? []) {
      if (!order.has(next)) { visit(next); low.set(node, Math.min(low.get(node), low.get(next))); }
      else if (onStack.has(next)) low.set(node, Math.min(low.get(node), order.get(next)));
    }
    if (low.get(node) !== order.get(node)) return;
    const group = [];
    let member;
    do { member = stack.pop(); onStack.delete(member); group.push(member); } while (member !== node);
    if (group.length > 1 || graph.get(node)?.has(node)) groups.push(group.sort());
  };
  for (const node of [...graph.keys()].sort()) if (!order.has(node)) visit(node);
  return groups.sort((a, b) => a[0].localeCompare(b[0]));
}

// ---------------------------------------------------------------------------------------------------------------
// Measuring the tree.

function walk(directory, keep) {
  if (!existsSync(directory)) return [];
  const files = [];
  for (const entry of readdirSync(directory, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) { if (!SKIPPED_DIRECTORIES.has(entry.name)) files.push(...walk(path, keep)); }
    else if (keep(entry.name)) files.push(path);
  }
  return files;
}

const toRepoPath = (path) => relative(ROOT, path).split(sep).join("/");
const isCode = (name) => CODE_EXTENSIONS.has(extname(name)) && !name.endsWith(".d.ts");

/** Direct Merit payers called from app code outside the reward door (MERIT_GRANT_PATTERN). */
export function meritGrants(repoPath, code) {
  if (repoPath === REWARD_DOOR || !MERIT_GRANT_ROOTS.some((root) => repoPath.startsWith(root))) return 0;
  return (code.match(MERIT_GRANT_PATTERN) ?? []).length;
}

function measureFile(path) {
  const source = readFileSync(path, "utf8");
  const code = blankNonCode(source);
  const braces = matchBraces(code);
  const lineOf = lineIndex(source);
  const lines = source.split("\n").length - (source.endsWith("\n") ? 1 : 0);
  return {
    lines,
    longFunctions: longFunctions(code, braces, lineOf),
    silentCatches: silentCatches(code, braces, lineOf),
    imports: relativeImports(source, code),
    firstPrinting: (source.match(FIRST_PRINTING_PATTERN) ?? []).length,
    meritGrants: meritGrants(toRepoPath(path), code),
  };
}

export function measure() {
  const codeFiles = CODE_ROOTS.flatMap((root) => walk(join(ROOT, root), isCode));
  const contentFiles = CONTENT_ROOTS.flatMap((root) => walk(join(ROOT, root), (name) => name.endsWith(".json")));
  const files = {};
  const graph = new Map();
  const brokenImports = [];
  for (const path of codeFiles) {
    const repoPath = toRepoPath(path);
    const fileMeasure = measureFile(path);
    const edges = new Set();
    for (const { specifier, runtime } of fileMeasure.imports) {
      const target = resolveImport(path, specifier);
      if (!target) brokenImports.push({ file: repoPath, specifier });
      else if (runtime && isCode(target)) edges.add(toRepoPath(target));
    }
    graph.set(repoPath, edges);
    files[repoPath] = summarizeFile(fileMeasure);
  }
  for (const path of contentFiles) {
    const count = (readFileSync(path, "utf8").match(FIRST_PRINTING_PATTERN) ?? []).length;
    if (count) files[toRepoPath(path)] = { firstPrinting: count };
  }
  const cycles = importCycles(graph);
  return { totals: totalsOf(files, cycles, brokenImports), files: pruneEmpty(files), cycles, brokenImports };
}

function summarizeFile({ lines, longFunctions: long, silentCatches: silent, firstPrinting, meritGrants: grants }) {
  return {
    meritGrants: grants,
    lines,
    longFunctions: long.map(({ name, line, lines: length }) => `${name}@${line}:${length}`),
    silentCatches: silent.map(({ line, kind }) => `${kind}@${line}`),
    firstPrinting,
  };
}

function totalsOf(files, cycles, brokenImports) {
  const all = Object.values(files);
  const big = all.filter((file) => file.lines > FILE_LINE_LIMIT);
  const long = all.flatMap((file) => file.longFunctions ?? []).map((entry) => Number(entry.split(":").at(-1)));
  return {
    bigFiles: big.length,
    bigFileExcessLines: big.reduce((sum, file) => sum + file.lines - FILE_LINE_LIMIT, 0),
    longFunctions: long.length,
    longFunctionExcessLines: long.reduce((sum, length) => sum + length - FUNCTION_LINE_LIMIT, 0),
    silentCatches: all.reduce((sum, file) => sum + (file.silentCatches?.length ?? 0), 0),
    circularGroups: cycles.length,
    filesInCycles: cycles.reduce((sum, group) => sum + group.length, 0),
    brokenImports: brokenImports.length,
    firstPrintingLeftovers: all.reduce((sum, file) => sum + (file.firstPrinting ?? 0), 0),
    meritGrants: all.reduce((sum, file) => sum + (file.meritGrants ?? 0), 0),
  };
}

/** Keep only files worth tracking: big, or carrying a long function, a silent catch or a leftover. */
function pruneEmpty(files) {
  const kept = {};
  for (const [path, file] of Object.entries(files)) {
    const entry = {};
    if (file.lines > FILE_LINE_LIMIT) entry.lines = file.lines;
    if (file.longFunctions?.length) entry.longFunctions = file.longFunctions;
    if (file.silentCatches?.length) entry.silentCatches = file.silentCatches.length;
    if (file.firstPrinting) entry.firstPrinting = file.firstPrinting;
    if (file.meritGrants) entry.meritGrants = file.meritGrants;
    if (Object.keys(entry).length) kept[path] = entry;
  }
  return kept;
}

// ---------------------------------------------------------------------------------------------------------------
// The ratchet.

/** Metrics that got worse than the baseline: [{ metric, baseline, now }]. */
export function regressions(baselineTotals, nowTotals) {
  return Object.keys(METRIC_LABELS)
    .filter((metric) => (nowTotals[metric] ?? 0) > (baselineTotals[metric] ?? 0))
    .map((metric) => ({ metric, baseline: baselineTotals[metric] ?? 0, now: nowTotals[metric] }));
}

function fileScore(entry = {}) {
  return {
    lines: entry.lines ?? 0,
    longFunctions: entry.longFunctions?.length ?? 0,
    silentCatches: entry.silentCatches ?? 0,
    firstPrinting: entry.firstPrinting ?? 0,
    meritGrants: entry.meritGrants ?? 0,
  };
}

/** Files whose own numbers rose since the baseline, to point at where a regression came from. */
function worseFiles(baselineFiles, nowFiles) {
  const worse = [];
  for (const [path, entry] of Object.entries(nowFiles)) {
    const before = fileScore(baselineFiles[path]);
    const now = fileScore(entry);
    const rose = Object.keys(now).filter((key) => now[key] > before[key]).map((key) => `${key} ${before[key]} -> ${now[key]}`);
    if (rose.length) worse.push(`${path}: ${rose.join(", ")}`);
  }
  return worse;
}

function serializeBaseline(report) {
  const fileLines = Object.entries(report.files).map(([path, entry]) => `    ${JSON.stringify(path)}: ${JSON.stringify(entry)}`);
  return [
    "{",
    `  "limits": ${JSON.stringify({ fileLines: FILE_LINE_LIMIT, functionLines: FUNCTION_LINE_LIMIT })},`,
    `  "totals": ${JSON.stringify(report.totals, null, 2).replace(/\n/g, "\n  ")},`,
    `  "cycles": ${JSON.stringify(report.cycles)},`,
    `  "brokenImports": ${JSON.stringify(report.brokenImports)},`,
    "  \"files\": {",
    fileLines.join(",\n"),
    "  }",
    "}",
    "",
  ].join("\n");
}

function printTotals(baselineTotals, nowTotals) {
  for (const [metric, label] of Object.entries(METRIC_LABELS)) {
    const before = baselineTotals?.[metric];
    const now = nowTotals[metric];
    const mark = before === undefined ? "" : now > before ? "  WORSE" : now < before ? "  better" : "";
    console.log(`  ${label.padEnd(44)} ${String(now).padStart(7)}${before === undefined ? "" : `  (baseline ${before})`}${mark}`);
  }
}

function main(args) {
  const report = measure();
  if (args.includes("--json")) { console.log(JSON.stringify(report, null, 2)); return 0; }
  if (args.includes("--update")) {
    writeFileSync(BASELINE_PATH, serializeBaseline(report));
    console.log(`code health: baseline recorded in ${toRepoPath(BASELINE_PATH)}`);
    printTotals(null, report.totals);
    return 0;
  }
  if (!existsSync(BASELINE_PATH)) { console.error("code health: no baseline yet; run `npm run health -- --update`"); return 1; }
  const baseline = JSON.parse(readFileSync(BASELINE_PATH, "utf8"));
  console.log("code health (a ratchet: numbers may fall, never rise)");
  printTotals(baseline.totals, report.totals);
  const worse = regressions(baseline.totals, report.totals);
  if (!worse.length) {
    const improved = Object.keys(METRIC_LABELS).some((metric) => report.totals[metric] < baseline.totals[metric]);
    if (improved) console.log("\nSome numbers improved. Lock them in with `npm run health -- --update`.");
    return 0;
  }
  console.error(`\ncode health got worse: ${worse.map(({ metric, baseline: before, now }) => `${METRIC_LABELS[metric]} ${before} -> ${now}`).join("; ")}`);
  const files = worseFiles(baseline.files ?? {}, report.files);
  if (files.length) console.error(`files whose numbers rose:\n  ${files.join("\n  ")}`);
  const knownBroken = new Set((baseline.brokenImports ?? []).map(({ file, specifier }) => `${file} ${specifier}`));
  const newBroken = report.brokenImports.filter(({ file, specifier }) => !knownBroken.has(`${file} ${specifier}`));
  if (newBroken.length) console.error(`missing modules:\n  ${newBroken.map(({ file, specifier }) => `${file} imports ${specifier}`).join("\n  ")}`);
  const knownCycles = new Set((baseline.cycles ?? []).map((group) => group.join(" ")));
  const newCycles = report.cycles.filter((group) => !knownCycles.has(group.join(" ")));
  if (newCycles.length) console.error(`circular imports:\n  ${newCycles.map((group) => group.join(" <-> ")).join("\n  ")}`);
  return 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
