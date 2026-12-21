// Theme token contrast for the CSS tests: reads the light and dark token blocks of app/ui/globals.css (never copied
// values), resolves a token to a colour and gives the WCAG contrast ratio of two colours, so a token change that breaks
// a pair fails the test that names it. Also reads which token a stylesheet rule uses, so a test checks the real pair.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const GLOBALS = readFileSync(new URL("../../app/ui/globals.css", import.meta.url), "utf8");

/** The custom properties declared in one top-level block of the tokens layer, e.g. `:root {` or `:root[data-theme="dark"] {`. */
function block(opener) {
  const start = GLOBALS.indexOf(`  ${opener} {`);
  assert.ok(start >= 0, `globals.css has ${opener}`);
  const end = GLOBALS.indexOf("\n  }", start);
  const tokens = {};
  for (const match of GLOBALS.slice(start, end).matchAll(/(--pf-[\w-]+):\s*([^;]+);/g)) tokens[match[1]] = match[2].trim();
  return tokens;
}

const LIGHT = block(":root");
/** Each theme's tokens as the cascade sees them: dark inherits every light token it does not redefine. */
export const THEMES = { light: LIGHT, dark: { ...LIGHT, ...block(':root[data-theme="dark"]') } };

const hex = (value) => { const short = value.replace("#", ""); const digits = short.length === 3 ? [...short].map((digit) => digit + digit).join("") : short; return [0, 2, 4].map((at) => parseInt(digits.slice(at, at + 2), 16)); };

/** Resolves a token to [r, g, b]: hex values, var() aliases and the one color-mix shape the tokens use. */
export function resolve(tokens, value, depth = 0) {
  assert.ok(depth < 8, `token loop at ${value}`);
  const alias = /^var\((--pf-[\w-]+)(?:,\s*[^)]+)?\)$/.exec(value);
  if (alias) return resolve(tokens, tokens[alias[1]] ?? assert.fail(`no ${alias[1]}`), depth + 1);
  const mix = /^color-mix\(in srgb, (.+) (\d+)%, (#[0-9a-f]{3}|#[0-9a-f]{6})\)$/i.exec(value);
  if (mix) { const a = resolve(tokens, mix[1], depth + 1); const b = hex(mix[3]); const weight = Number(mix[2]) / 100; return a.map((channel, index) => Math.round(channel * weight + b[index] * (1 - weight))); }
  assert.match(value, /^#[0-9a-f]{6}$/i, `a plain colour: ${value}`);
  return hex(value);
}

const luminance = (rgb) => { const [r, g, b] = rgb.map((channel) => { const c = channel / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const contrast = (a, b) => { const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };

/** A stylesheet of the app with its comments removed. */
export const readCss = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

const declares = (body, property) => new RegExp(`(?:^|[;{\\s])${property}:`).test(` ${body}`);

/**
 * The body of the last rule with this exact selector text in a stylesheet, and where it starts. With `property`, the
 * last such rule that declares it: a later rule for the same selector often only resizes the element at a breakpoint.
 */
export function ruleOf(file, selector, property) {
  const css = readCss(file);
  for (let at = css.lastIndexOf(`${selector} {`); at >= 0; at = css.lastIndexOf(`${selector} {`, at - 1)) {
    const body = css.slice(css.indexOf("{", at) + 1, css.indexOf("}", at));
    if (!property || declares(body, property)) return { body, at, css };
  }
  assert.fail(`${file} has ${selector}${property ? ` declaring ${property}` : ""}`);
}

/** The var(--pf-*) token a property takes in the last rule with this exact selector text that declares it. */
export function tokenOf(file, selector, property) {
  const value = new RegExp(`(?:^|[;{\\s])${property}:\\s*var\\((--pf-[\\w-]+)`).exec(` ${ruleOf(file, selector, property).body}`);
  assert.ok(value, `${selector} takes its ${property} from a --pf token`);
  return value[1];
}

/** Non-text contrast (WCAG 1.4.11): every pair reaches 3:1 in light and in dark. */
export function assertThreeToOne(pairs) {
  for (const [label, foreground, background] of pairs) for (const [theme, tokens] of Object.entries(THEMES)) {
    const ratio = contrast(resolve(tokens, `var(${foreground})`), resolve(tokens, `var(${background})`));
    assert.ok(ratio >= 3, `${theme}: ${label}, ${foreground} on ${background}, is ${ratio.toFixed(2)}:1`);
  }
}
