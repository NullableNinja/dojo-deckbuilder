// The table HUD's status layers (app/mat/hp-bar.css): every status the bar shows has a static layer, drawn from tokens,
// whose ink stroke reaches 3:1 (WCAG 1.4.11) against every health tier's fill, in light and in dark, and with reduced
// motion on as well as off: the stroke is never inside the motion block and never starts hidden. Washes a layer lays
// over the fill are counted, so the stroke is checked against what is really behind it. The values come from the tokens.
import assert from "node:assert/strict";
import test from "node:test";
import { THEMES, contrast, readCss, resolve, ruleOf } from "../helpers/theme-contrast.mjs";

const FILE = "app/mat/hp-bar.css";
const fillLayer = (mood) => `  .playtest-shell.mat-v3 .battle-hud-fighter.hp-${mood} .hp-row > i > em.hp-fill::before`;
/** Each status (and the heal flash) and the rule that draws its static layer. */
const LAYERS = {
  rushed: fillLayer("rushed"), creased: fillLayer("creased"), shocked: fillLayer("shocked"), poisoned: fillLayer("poisoned"), bleeding: fillLayer("bleeding"),
  frozen: "  .hp-frost", soaked: "  .hp-wave", burning: "  .hp-flames", guarded: "  .hp-shield", heal: "  .hp-heal",
};
const TIERS = ["--pf-health-high", "--pf-health-warning", "--pf-health-critical"];
const STROKE = "--pf-status-ink";

/** Where the motion-only rules sit: inside the prefers-reduced-motion: no-preference block. */
function motionBlock(css) {
  const start = css.indexOf("@media (prefers-reduced-motion: no-preference)");
  let depth = 0;
  for (let at = css.indexOf("{", start); at < css.length; at += 1) {
    if (css[at] === "{") depth += 1;
    if (css[at] === "}" && --depth === 0) return [start, at];
  }
  return [start, css.length];
}

/** A wash `color-mix(in srgb, var(--x) N%, transparent)` laid over a fill: the colour the eye sees behind the stroke. */
const over = (wash, share, fill) => wash.map((channel, index) => Math.round(channel * share + fill[index] * (1 - share)));

for (const [status, selector] of Object.entries(LAYERS)) {
  test(`${status}: a static ink stroke reaches 3:1 on every tier, light and dark, with reduced motion on and off`, () => {
    const { body, at, css } = ruleOf(FILE, selector);
    const [motionStart, motionEnd] = motionBlock(css);
    assert.ok(at < motionStart || at > motionEnd, "drawn outside the motion block, so reduced motion keeps it");
    assert.match(body, new RegExp(`var\\(${STROKE}\\)`), "the layer has an ink stroke");
    assert.doesNotMatch(body, /--pf-gloss/, "the gloss is near-invisible at night");
    const washes = [...body.matchAll(/color-mix\(in srgb, var\((--pf-[\w-]+)\) (\d+)%, transparent\)/g)].map(([, token, share]) => [token, Number(share) / 100]);
    for (const [theme, tokens] of Object.entries(THEMES)) {
      const stroke = resolve(tokens, `var(${STROKE})`);
      for (const tier of TIERS) {
        const fill = resolve(tokens, `var(${tier})`);
        for (const [label, behind] of [[tier, fill], ...washes.map(([token, share]) => [`${token} ${share * 100}% over ${tier}`, over(resolve(tokens, `var(${token})`), share, fill)])]) {
          const ratio = contrast(stroke, behind);
          assert.ok(ratio >= 3, `${theme}: ${status} stroke on ${label} is ${ratio.toFixed(2)}:1`);
        }
      }
    }
  });
}

test("the fill layer is drawn for every status that has no element of its own", () => {
  const { body } = ruleOf(FILE, "  .playtest-shell.mat-v3 .battle-hud-fighter:is(.hp-rushed, .hp-creased, .hp-shocked, .hp-poisoned, .hp-bleeding) .hp-row > i > em.hp-fill::before");
  assert.match(body, /content: ""/);
  assert.doesNotMatch(body, /opacity: 0/);
});

test("the heal flash fades in every motion setting (a fade is not movement), in its own status colour", () => {
  const { body, at, css } = ruleOf(FILE, "  .hp-heal");
  const [motionStart, motionEnd] = motionBlock(css);
  assert.ok(at < motionStart || at > motionEnd, "the flash runs outside the motion block");
  assert.match(body, /animation: hp-heal /);
  assert.equal([...css.matchAll(/animation: hp-heal /g)].length, 1, "one flash rule");
  assert.doesNotMatch(css.match(/@keyframes hp-heal \{[^\n]*\n/)[0], /transform|translate|scale/, "opacity only");
  assert.match(body, /background: var\(--pf-status-heal\)/);
});

test("the status tokens have values of their own in light and in dark", () => {
  const globals = readCss("app/ui/globals.css");
  const dark = globals.match(/ {2}:root\[data-theme="dark"\] \{[\s\S]*?\n {2}\}/)[0];
  for (const token of ["--pf-status-frost", "--pf-status-water", "--pf-status-heal", "--pf-status-poison", "--pf-status-shock"]) {
    assert.match(THEMES.light[token] ?? "", /^#[0-9a-f]{6}$/i, `${token} in light`);
    assert.match(dark, new RegExp(`${token}:\\s*#[0-9a-f]{6}`, "i"), `${token} in dark`);
  }
});

test("one critical pulse, on the critical tier, and only with motion allowed", () => {
  const css = readCss(FILE);
  const [motionStart, motionEnd] = motionBlock(css);
  const pulses = [...css.matchAll(/animation: hp-critical/g)].map((match) => match.index);
  assert.equal(pulses.length, 1);
  assert.ok(pulses[0] > motionStart && pulses[0] < motionEnd);
  assert.match(css.slice(css.lastIndexOf("\n", pulses[0]), pulses[0]), /\.hp-tier-critical /);
  const mat = readCss("app/mat/mat.css");
  assert.doesNotMatch(mat, /pf-hp-critical|hp-tier-(warning|critical) > div > i > em/, "mat.css's hardcoded tier gradients and pulse are gone");
  assert.doesNotMatch(mat, /\.battle-hud-fighter > div > i > em \{[^}]*linear-gradient/);
});

test("the Guarded outline sits on the bar's ink border, 3:1 against it in both themes", () => {
  const { body } = ruleOf(FILE, "  .playtest-shell.mat-v3 .battle-hud-fighter.hp-guarded .hp-row > i");
  assert.match(body, /outline: 2px solid var\(--pf-guard\)/);
  assert.match(body, /outline-offset: 0/);
  for (const [theme, tokens] of Object.entries(THEMES)) {
    const ratio = contrast(resolve(tokens, "var(--pf-guard)"), resolve(tokens, "var(--pf-stage-edge)"));
    assert.ok(ratio >= 3, `${theme}: the guard outline on the stage edge is ${ratio.toFixed(2)}:1`);
  }
});

test("each status is one colour on the card and on the bar: the card's tabs alias the HP bar's status hues (FV-6)", () => {
  const fx = readCss("app/mat/arena-card-fx.css");
  const light = fx.slice(fx.indexOf("  .arena-card-fx {"), fx.indexOf("\n  }", fx.indexOf("  .arena-card-fx {")));
  const dark = fx.slice(fx.indexOf(':root[data-theme="dark"] .arena-card-fx {'), fx.indexOf("\n  }", fx.indexOf(':root[data-theme="dark"] .arena-card-fx {')));
  for (const [card, status] of [["--fx-burn", "--pf-status-fire"], ["--fx-poison", "--pf-status-poison"], ["--fx-wetfloor", "--pf-status-water"], ["--fx-shock", "--pf-status-shock"]]) {
    assert.match(light, new RegExp(`${card}: var\\(${status}\\);`), `${card} is ${status}`);
    assert.doesNotMatch(dark, new RegExp(`${card}:`), `${card} has no night value of its own: ${status} carries it`);
  }
});

test("the table HUD's track is the board charcoal, not a hardcoded wine (FV-8)", () => {
  const mat = readCss("app/mat/mat.css");
  assert.match(mat, /\.playtest-shell\.mat-v3 \.battle-hud-fighter > div > i \{[^}]*background: var\(--pf-board-charcoal\) !important;/);
  assert.doesNotMatch(mat, /#3a1a1a/i);
});

test("the rising Poisoned bubbles stay round: no HUD track rule reaches every i in the fighter's HUD", () => {
  const mat = readCss("app/mat/mat.css");
  assert.doesNotMatch(mat, /\.battle-hud-fighter(?:--ai)? i\s*[,{]/, "a track rule names the track (> div > i), not every i");
  assert.match(readCss(FILE), /\.hp-bubbles i \{[^}]*width: 6px; height: 6px;[^}]*border-radius: 50%;/);
});
