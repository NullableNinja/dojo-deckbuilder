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
