// Contrast fixes from the December 2026 accessibility audit (docs/qa/accessibility-2026-12.md). Each rule must colour
// its text with a token that reaches WCAG AA against the surface it sits on, in light AND dark: the token values are
// read from app/ui/globals.css (@layer tokens), never copied here, so a token change that breaks a pair fails too.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { THEMES, contrast, resolve } from "../helpers/theme-contrast.mjs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

/** The live mat's board aliases (app/mat/mat.css, .playtest-shell--live) for the --pf board tokens. */
const MAT_ALIASES = { "--mat-ink-soft": "--pf-board-ink-soft", "--mat-dim": "--pf-board-recess" };

/** The colour token the last (winning) rule with this exact selector text gives its text. */
function textToken(file, selector) {
  const css = read(file);
  const at = css.lastIndexOf(`${selector} {`);
  assert.ok(at >= 0, `${file} has ${selector}`);
  const body = css.slice(at, css.indexOf("}", at));
  const color = /(?:^|[;{\s])color:\s*var\((--(?:pf|mat)-[\w-]+)\)/.exec(body);
  assert.ok(color, `${selector} colours its text with a --pf (or --mat alias) token`);
  return MAT_ALIASES[color[1]] ?? color[1];
}

// [file, selector, surface token under it, minimum ratio (4.5 normal text, 3 large text), audit finding]
const PAIRS = [
  ["app/home/home-folder.css", "  .home-folder-tabs .bulletin-steps :is(span, strong)", "--pf-manila", 4.5, "A11Y-1: the Bulletin pager label on the manila folder"],
  ["app/ui/globals.css", "  .chapter-nav button.active b", "--pf-surface-dim", 4.5, "A11Y-2: the open chapter's number in the Rules index"],
  ["app/mat/mat.css", ".playtest-shell--live .impact-readout > header span,\n.playtest-shell--live .impact-readout > span", "--pf-surface-raised", 4.5, "A11Y-3: the mat's Latest filing label"],
  ["app/mat/mat.css", "  .playtest-shell--live .live-mat-play--stage .mat-lane-toggle > span", "--pf-board-recess", 4.5, "A11Y-6: the mat's lane toggle label"],
  ["app/mat/mat.css", "  .playtest-shell--live .live-mat-play--stage .mat-lane-toggle > b", "--pf-board-recess", 4.5, "A11Y-7: the mat's lane toggle count (board soft ink)"],
  ["app/mat/choice-dialog.css", "  .qd-choice__kind", "--pf-surface", 4.5, "A11Y-8: the decision sheet's card-kind label"],
  ["app/mat/boss-v3.css", '.boss-v2-aim button[aria-checked="true"]', "--pf-blue-fill", 4.5, "A11Y-10: a Boss header's selected aim (its blue fill's own ink)"],
];

for (const [file, selector, surface, minimum, finding] of PAIRS) {
  test(`${finding} reaches ${minimum}:1 in light and dark`, () => {
    const token = textToken(file, selector);
    for (const [theme, tokens] of Object.entries(THEMES)) {
      const ratio = contrast(resolve(tokens, `var(${token})`), resolve(tokens, `var(${surface})`));
      assert.ok(ratio >= minimum, `${theme}: ${token} on ${surface} is ${ratio.toFixed(2)}:1`);
    }
  });
}

test("A11Y-4: the mat's combat cue word uses a text shade, not the bright frame colour", () => {
  const mat = read("app/mat/mat.css");
  // The word never falls back to the bright frame colour: no --vfx-text means ink (arena accents, debuff).
  assert.match(mat, /\.playtest-vfx-cue--combat strong \{ display: block; color: var\(--vfx-text, var\(--pf-ink\)\);/);
  const fx = read("app/mat/arena-card-fx.css");
  for (const [cue, token, css] of [["attack", "--pf-brass-text", mat], ["certified", "--pf-brass-text", mat], ["promotion", "--pf-brass-text", mat], ["damage", "--pf-action-text", mat], ["boost", "--pf-brass-text", fx]]) {
    assert.match(css, new RegExp(`\\.playtest-vfx-cue--${cue} \\{[^}]*--vfx-ink: var\\(--pf-[\\w-]+\\); --vfx-text: var\\(${token}\\);`), `${cue} cue`);
    for (const [theme, tokens] of Object.entries(THEMES)) {
      const ratio = contrast(resolve(tokens, `var(${token})`), resolve(tokens, "var(--pf-surface-raised)"));
      assert.ok(ratio >= 3, `${theme}: the ${cue} cue (22px+ bold, large text) is ${ratio.toFixed(2)}:1`);
    }
  }
});

test("A11Y-5 / W1-21: the Forge's five steps wrap as plain text, so nothing needs keyboard scrolling or a tab stop", () => {
  // The steps used to be one sideways-scrolling row of chips, made focusable so a keyboard could scroll it (A11Y-5). The
  // design study (W1-21) made them plain wrapping text: with nothing to scroll, the list must not be a tab stop.
  assert.match(read("app/forge/forge-home.tsx"), /<ol className="forge-step-chips" aria-label="The five steps">/);
  const css = read("app/forge/card-forge.css");
  assert.match(css, /\.forge-step-chips \{ display: flex; flex-wrap: wrap;/);
  assert.doesNotMatch(css, /\.forge-step-chips \{[^}]*(overflow-x|nowrap)/, "no sideways scroll at any width");
});

test("A11Y-9: a Personnel folder's name tab sits on front-panel manila, so its manila ink reaches 4.5:1 in light and dark", () => {
  const css = read("app/career/personnel.css");
  const tab = /\.personnel-folder-tab \{([^}]*)\}/.exec(css)?.[1] ?? "";
  assert.match(tab, /background: var\(--pf-manila\);/, "not --pf-manila-deep (3.7:1 in dark)");
  assert.doesNotMatch(tab, /(^|;)\s*color:/, "the tab inherits the folder's manila ink");
  for (const [theme, tokens] of Object.entries(THEMES)) {
    const ratio = contrast(resolve(tokens, "var(--pf-manila-ink)"), resolve(tokens, "var(--pf-manila)"));
    assert.ok(ratio >= 4.5, `${theme}: manila ink on manila is ${ratio.toFixed(2)}:1`);
  }
});

// A11Y-10 (V3 sweep): a fighter's status tab (app/mat/arena-card-fx.css) is its effect colour mixed into panel ink, with
// paper words; shock and haste are bright, so they print ink on the bare colour. Every tab is held to 4.5:1 in both
// themes, read from the stylesheet's own theme blocks so a new effect or a colour change is checked too.
const ARENA_FX = read("app/mat/arena-card-fx.css");
const fxBlock = (opener) => { const start = ARENA_FX.indexOf(`  ${opener} {`); assert.ok(start >= 0, `arena-card-fx.css has ${opener}`); const body = ARENA_FX.slice(start, ARENA_FX.indexOf("\n  }", start)); return Object.fromEntries([...body.matchAll(/(--fx-[\w-]+):\s*([^;]+);/g)].map((match) => [match[1], match[2].trim()])); };
const FX_LIGHT = fxBlock(".arena-card-fx");
const FX_THEMES = { light: FX_LIGHT, dark: { ...FX_LIGHT, ...fxBlock(':root[data-theme="dark"] .arena-card-fx') } };
const INK_ON_COLOUR = new Set([...ARENA_FX.matchAll(/\.fx-tab:is\(([^)]*)\) \{ color: var\(--fx-ink\); background: var\(--c\); \}/g)].flatMap((match) => [...match[1].matchAll(/data-effect="(\w+)"/g)].map((effect) => effect[1])));
const EFFECTS = [...ARENA_FX.matchAll(/\.arena-card-fx \[data-effect="(\w+)"\] \{ --c: var\(--fx-(\w+)\); \}/g)].map((match) => [match[1], `--fx-${match[2]}`]);

test("A11Y-10: the status-tab rules the contrast rows read are still in place", () => {
  assert.match(ARENA_FX, /\.fx-tab \{[^}]*color: var\(--fx-paper\);[^}]*background: color-mix\(in srgb, var\(--c, var\(--fx-ink\)\) var\(--fx-tab-tint\), var\(--fx-ink\)\);/);
  assert.deepEqual([...INK_ON_COLOUR].sort(), ["haste", "shock"]);
  assert.ok(EFFECTS.length >= 13, `every effect has a tab colour (${EFFECTS.length})`);
});

for (const [effect, colourToken] of EFFECTS) {
  test(`A11Y-10: the ${effect} status tab's words reach 4.5:1 in light and dark`, () => {
    for (const [theme, fx] of Object.entries(FX_THEMES)) {
      const tokens = THEMES[theme];
      const fxColour = (name) => resolve(tokens, fx[name]);
      const ink = fxColour("--fx-ink"), colour = fxColour(colourToken);
      const weight = Number.parseFloat(fx["--fx-tab-tint"]) / 100;
      const [words, surface] = INK_ON_COLOUR.has(effect) ? [ink, colour] : [fxColour("--fx-paper"), colour.map((channel, index) => Math.round(channel * weight + ink[index] * (1 - weight)))];
      const ratio = contrast(words, surface);
      assert.ok(ratio >= 4.5, `${theme}: ${effect} tab is ${ratio.toFixed(2)}:1`);
    }
  });
}

test("A11Y-11: the Fundamentals folder tabs' hint is the folder's ink at every width, 4.5:1 on a resting and a chosen tab", () => {
  const css = read("app/learn/fundamentals.css");
  // Top level, not only in the phone block: on wider screens the shared page-tabs hint is --pf-muted (1.4:1 in dark here).
  const hint = /^\.exam-file \.page-tabs button small \{([^}]*)\}/m.exec(css)?.[1] ?? assert.fail("a top-level rule for the tab hint");
  assert.match(hint, /color: var\(--pf-manila-ink\)/);
  for (const [theme, tokens] of Object.entries(THEMES)) {
    const ink = resolve(tokens, "var(--pf-manila-ink)");
    const chosen = resolve(tokens, "var(--pf-manila)");
    // A resting tab: color-mix(in srgb, --pf-manila-deep 40%, --pf-manila), as fundamentals.css paints it.
    const deep = resolve(tokens, "var(--pf-manila-deep)");
    const resting = chosen.map((channel, index) => Math.round(deep[index] * 0.4 + channel * 0.6));
    for (const [tab, surface] of [["chosen", chosen], ["resting", resting]]) {
      const ratio = contrast(ink, surface);
      assert.ok(ratio >= 4.5, `${theme}, ${tab} tab: ${ratio.toFixed(2)}:1`);
    }
  }
});
