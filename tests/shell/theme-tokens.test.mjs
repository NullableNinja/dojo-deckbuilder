// Token-system guards from the site consistency audit: the mistakes here drop a declaration silently in the browser,
// so neither the build nor a screenshot at a glance catches them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const sources = (dir, pattern) => readdirSync(new URL(`../../${dir}/`, import.meta.url), { recursive: true }).filter((name) => pattern.test(name)).map((name) => `${dir}/${name}`);
const cssFiles = sources("app", /\.css$/);
const codeFiles = [...cssFiles, ...sources("app", /\.tsx?$/), ...sources("src", /\.tsx?$/)];
const globals = read("app/ui/globals.css");

test("whole box-shadow tokens are never used as a colour", () => {
  // "3px 4px 0 var(--pf-shadow-ink)" is invalid at computed-value time and the browser drops the declaration.
  const listTokens = /[\d.](?:px|cqw|em|rem|%)?\s+var\(--pf-(?:shadow-paper|shadow-lifted|shadow-ink|stack-sheets|stack-sheets-lifted)[,)]/;
  const offenders = cssFiles.flatMap((file) => read(file).split("\n").map((line, index) => ({ file, line: index + 1, text: line })).filter(({ text }) => listTokens.test(text)));
  assert.deepEqual(offenders.map(({ file, line }) => `${file}:${line}`), [], "use --pf-shadow-ink-color for a hand-built shadow");
});

test("every --pf token that is read is defined", () => {
  const defined = new Set();
  const used = new Map();
  for (const file of codeFiles) {
    const text = read(file);
    for (const [, name] of text.matchAll(/(--pf-[\w-]+)\s*["']?\s*:/g)) defined.add(name);
    for (const [, name] of text.matchAll(/var\((--pf-[\w-]+)/g)) if (!used.has(name)) used.set(name, file);
  }
  const missing = [...used].filter(([name]) => !defined.has(name)).map(([name, file]) => `${name} (${file})`);
  assert.deepEqual(missing, []);
});

test("guard green is not borrowed through the legacy aliases", () => {
  assert.doesNotMatch(globals, /--green\s*:|--paper-green\s*:/);
  const offenders = cssFiles.filter((file) => /var\(--(?:green|paper-green)\)/.test(read(file)));
  assert.deepEqual(offenders, []);
});

test("the pre-paint theme colours match the tokens", () => {
  const lightRoot = globals.slice(globals.indexOf(":root {"), globals.indexOf(':root[data-theme="dark"] {'));
  const darkRoot = globals.slice(globals.indexOf(':root[data-theme="dark"] {'));
  const lightHeader = lightRoot.match(/--pf-surface-raised:\s*(#[0-9a-f]{6})/i)[1];
  const darkCanvas = darkRoot.match(/--pf-canvas-deep:\s*(#[0-9a-f]{6})/i)[1];
  const preferences = read("app/platform/user-preferences.ts");
  assert.match(preferences, new RegExp(`light: "${lightHeader}"`));
  assert.match(preferences, new RegExp(`dark: "${darkCanvas}"`));
  const html = read("index.html");
  assert.match(html, new RegExp(`theme === "dark" \\? "${darkCanvas}" : "${lightHeader}"`));
  assert.match(html, /paper-fu-theme/);
});

// Design study W1-16: active tabs, chips, bands and badges fill with ink-blue in both themes. In dark --pf-blue is pale
// grey (for lines and text), so fills read a pair of their own: deep ink-blue with cream on it, readable and focusable.
test("the ink-blue fill pair is ink-blue in both themes, with readable cream and a visible focus ring", () => {
  const lum = (hex) => { const [r, g, b] = [0, 2, 4].map((at) => parseInt(hex.slice(1 + at, 3 + at), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ratio = (a, b) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
  const dark = globals.slice(globals.indexOf(':root[data-theme="dark"] {'));
  const value = (css, name) => css.match(new RegExp(`${name}: (#[0-9a-f]{6})`))[1];
  const light = { fill: value(globals, "--pf-blue-fill"), on: value(globals, "--pf-on-blue-fill"), focus: value(globals, "--pf-brass-on-ink") };
  const night = { fill: value(dark, "--pf-blue-fill"), on: value(dark, "--pf-on-blue-fill"), focus: value(dark, "--pf-brass") };
  for (const [name, theme] of [["light", light], ["dark", night]]) {
    assert.ok(ratio(theme.fill, theme.on) >= 4.5, `${name}: cream on the fill ${ratio(theme.fill, theme.on).toFixed(2)}:1`);
    assert.ok(ratio(theme.fill, theme.focus) >= 3, `${name}: the focus ring on the fill ${ratio(theme.fill, theme.focus).toFixed(2)}:1`);
  }
  const [r, g, b] = [0, 2, 4].map((at) => parseInt(night.fill.slice(1 + at, 3 + at), 16));
  assert.ok(b > r + 40 && b > g, "dark's fill is ink-blue, not grey");
  const fills = cssFiles.filter((path) => !path.startsWith("app/labs/")).flatMap((path) => read(path).split("\n").filter((line) => /background: var\(--pf-blue\)[;\s]/.test(line) && /color: var\(--pf-on-blue\)/.test(line)).map((line) => `${path}: ${line.trim().slice(0, 80)}`));
  assert.deepEqual(fills, [], "no active fill pairs the pale --pf-blue with --pf-on-blue");
  const shell = read("app/shell/shell.css");
  assert.match(shell, /\.shell-tab\[aria-current="page"\] \{ color: var\(--pf-on-blue-fill\); background: var\(--pf-blue-fill\); \}/);
  assert.match(shell, /\.shell-tab:is\(\[aria-current="page"\], \[aria-current="true"\]\)::before \{[^}]*background: var\(--pf-brass\);/, "the sub-route tab gets the brass tick too");
  assert.match(shell, /\.shell-tab\[aria-current="true"\] \{ color: var\(--pf-ink\); border: 2px solid var\(--pf-blue\); \}/);
});
