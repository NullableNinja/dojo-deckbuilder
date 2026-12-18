// W2-24 night ink-blue (docs/decisions/w2-24-night-ink.md): at night the stage, the ink panel and the ink fills are the
// day's ink-navy family, not graphite, and every pair that sits on them still reads. All values come from the token
// blocks of app/ui/globals.css through the shared resolver, so a token change that breaks a pair fails the test naming it.
import test from "node:test";
import assert from "node:assert/strict";
import { THEMES, contrast, readCss, resolve, ruleOf, tokenOf } from "../helpers/theme-contrast.mjs";

const NIGHT = THEMES.dark;
const colour = (tokens, token) => resolve(tokens, `var(${token})`);
const ratio = (tokens, foreground, background) => contrast(colour(tokens, foreground), colour(tokens, background));

/** Hue in degrees and saturation (chroma over the brightest channel) of an [r, g, b] colour. */
function hueAndSaturation([r, g, b]) {
  const max = Math.max(r, g, b), chroma = max - Math.min(r, g, b);
  if (!chroma) return { hue: 0, saturation: 0 };
  const sector = max === r ? ((g - b) / chroma) % 6 : max === g ? (b - r) / chroma + 2 : (r - g) / chroma + 4;
  return { hue: (sector * 60 + 360) % 360, saturation: chroma / max };
}

/** Fails unless the token is ink-blue (hue 200-225 degrees, clearly saturated) in that theme: graphite is about 0.2. */
function assertInkBlue(tokens, token, theme) {
  const { hue, saturation } = hueAndSaturation(colour(tokens, token));
  assert.ok(hue >= 200 && hue <= 225 && saturation >= 0.35, `${theme}: ${token} is ink-blue (hue ${hue.toFixed(0)}, saturation ${saturation.toFixed(2)})`);
}

const STAGES = ["--pf-stage", "--pf-stage-deep", "--pf-stage-glow", "--pf-ink-panel"];
/** Each theme whose stage family is ink-blue, for the pair tests below: a graphite night stage fails here first. */
const inkThemes = () => Object.entries(THEMES).map(([theme, tokens]) => { for (const token of STAGES) assertInkBlue(tokens, token, theme); return [theme, tokens]; });

test("the night stage family and the ink fills are ink-blue, the day's family, never graphite", () => {
  for (const token of [...STAGES, "--pf-stage-edge", "--pf-blue-deep", "--pf-floor-top", "--pf-floor-bottom"]) assertInkBlue(NIGHT, token, "dark");
  for (const token of STAGES) {
    const day = hueAndSaturation(colour(THEMES.light, token)).hue, night = hueAndSaturation(colour(NIGHT, token)).hue;
    assert.ok(Math.abs(day - night) <= 15, `${token}: night hue ${night.toFixed(0)} is within 15 degrees of the day's ${day.toFixed(0)}`);
  }
});

test("cream and brass text reach 4.5:1 on every stage and the ink panel, light and dark", () => {
  for (const [theme, tokens] of inkThemes()) for (const surface of STAGES) for (const text of ["--pf-on-ink", "--pf-brass-on-ink", "--pf-on-blue-fill"]) {
    const value = ratio(tokens, text, surface);
    assert.ok(value >= 4.5, `${theme}: ${text} on ${surface} is ${value.toFixed(2)}:1`);
  }
});

test("--pf-blue-line is the day's ink-blue and reaches 3:1 on the canvas and paper at night; the quiet tab uses it", () => {
  assert.deepEqual(colour(THEMES.light, "--pf-blue-line"), colour(THEMES.light, "--pf-blue"), "by day the rule is --pf-blue, unchanged");
  assertInkBlue(NIGHT, "--pf-blue-line", "dark");
  for (const [theme, tokens] of Object.entries(THEMES)) for (const surface of ["--pf-canvas", "--pf-surface", "--pf-surface-raised"]) {
    const value = ratio(tokens, "--pf-blue-line", surface);
    assert.ok(value >= 3, `${theme}: --pf-blue-line on ${surface} is ${value.toFixed(2)}:1`);
  }
  assert.equal(tokenOf("app/ui/globals.css", "  .page-tabs button.is-on", "border-bottom-color"), "--pf-blue-line");
});

test("the focus ring reaches 3:1 on the night stage and the ink panel, on-stage ring and page ring alike", () => {
  for (const [theme, tokens] of inkThemes()) for (const surface of STAGES) for (const ring of ["--pf-focus", "--pf-focus-on-stage"]) {
    if (theme === "light" && ring === "--pf-focus") continue; // By day the page ring is ink-blue; stages switch to the on-stage ring.
    const value = ratio(tokens, ring, surface);
    assert.ok(value >= 3, `${theme}: ${ring} on ${surface} is ${value.toFixed(2)}:1`);
  }
});

test("at night the ember action and brass certification stand out from the stage at 3:1 or more", () => {
  const [, tokens] = inkThemes().find(([theme]) => theme === "dark");
  for (const surface of STAGES) for (const mark of ["--pf-action", "--pf-brass", "--pf-brass-on-ink"]) {
    const value = ratio(tokens, mark, surface);
    assert.ok(value >= 3, `dark: ${mark} on ${surface} is ${value.toFixed(2)}:1`);
  }
});

test("manila ink reads at 4.5:1 on the manila front, the deep fold and a resting tab, light and dark", () => {
  for (const [theme, tokens] of Object.entries(THEMES)) {
    const ink = colour(tokens, "--pf-manila-ink"), front = colour(tokens, "--pf-manila"), deep = colour(tokens, "--pf-manila-deep");
    const resting = deep.map((channel, index) => Math.round(channel * 0.4 + front[index] * 0.6)); // fundamentals.css's resting tab
    for (const [label, surface] of [["--pf-manila", front], ["--pf-manila-deep", deep], ["a resting tab", resting]]) {
      const value = contrast(ink, surface);
      assert.ok(value >= 4.5, `${theme}: --pf-manila-ink on ${label} is ${value.toFixed(2)}:1`);
    }
  }
});

/** An rgba() line token laid over an opaque surface. */
function over(lineValue, surface) {
  const [r, g, b, alpha] = /rgba\(([^)]+)\)/.exec(lineValue)[1].split(",").map(Number);
  return [r, g, b].map((channel, index) => Math.round(channel * alpha + surface[index] * (1 - alpha)));
}

test("a locked Story cover's silhouette reaches 3:1 on its paper at night, drawn in the strong line", () => {
  const { body } = ruleOf("app/story/story.css", ':root[data-theme="dark"] .saga-cover.is-locked .saga-silhouette');
  assert.match(body, /background: var\(--pf-line-strong\)/);
  assert.doesNotMatch(readCss("app/story/story.css"), /^\.saga-cover\.is-locked \.saga-silhouette/m, "by day the cover keeps its ink-navy figure");
  const paper = colour(NIGHT, "--pf-surface");
  const value = contrast(over(NIGHT["--pf-line-strong"], paper), paper);
  assert.ok(value >= 3, `dark: the locked silhouette is ${value.toFixed(2)}:1`);
});
