// A full HP bar reads as full (owner report, mat-clunky PR 4): the phone HUD's "25/25" label sits in its own grid cell
// beside the bar, on the strip's paper, instead of as a solid chip inside the bar's right end that read as missing
// health in dark mode. The visible words drop " HP" for width; the progressbar's value text keeps it. The tracks behind
// the fill (phone and desktop) are neutral tokens, never a health or danger colour. Read from the source and the theme
// tokens, as the other CSS tests do.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { healthTier, healthTierWord, hpValueText } from "../../app/ui/hp-words.ts";
import { hpBarWords } from "../../app/mat/hp-ghost.ts";
import { THEMES, contrast, readCss, resolve, ruleOf, tokenOf } from "../helpers/theme-contrast.mjs";

const PHONE_CSS = "app/mat/phone-mat.css";
const DESK_CSS = "app/mat/mat.css";
const hud = readFileSync(new URL("../../app/mat/phone-mat.tsx", import.meta.url), "utf8");
const phoneBar = () => /<div className="pm-hp" role="progressbar"[^>]*>([\s\S]*?)\n\s*<\/div>\n(.*)/.exec(hud);

test("25/25 reads '25/25, Steady': the visible words drop ' HP', the value text keeps it, the tiers hold at 25 and 30 max", () => {
  assert.equal(healthTier(25, 25), "healthy");
  assert.equal(healthTierWord(25, 25), "Steady");
  assert.equal(hpValueText(25, 25), "25 of 25 HP, Steady");
  for (const [hp, max, tier] of [[17, 25, "healthy"], [16, 25, "warning"], [8, 25, "critical"], [30, 30, "healthy"], [20, 30, "healthy"], [11, 30, "warning"], [10, 30, "critical"]]) assert.equal(healthTier(hp, max), tier, `${hp}/${max}`);
  assert.equal(hpBarWords(25, 25, null), "25/25");
  assert.equal(hpBarWords(25, 25, { from: 92, width: 8, after: 23, lethal: false }), "25 → 23");
  assert.equal(hpBarWords(5, 30, { from: 0, width: 16.67, after: 0, lethal: true }), "5 → K.O.");
  assert.match(hud, /aria-valuetext=\{`\$\{hpValueText\(seat\.hp, seat\.maxHp\)\}\$\{ghostValueWords\(ghost\)\}`\}/);
});

test("at 25/25 nothing opaque sits inside the bar: its only children are the fill layers", () => {
  const bar = phoneBar();
  assert.ok(bar, "the phone HUD has its progressbar");
  const children = bar[1].split("\n").map((line) => line.trim()).filter(Boolean);
  for (const child of children) assert.match(child, /^(\{[^<]*)?<i /, `only <i> layers inside the bar: ${child}`);
  assert.match(hud, /const percent = Math\.max\(0, Math\.min\(100, seat\.hp \/ Math\.max\(1, seat\.maxHp\) \* 100\)\);/, "a full seat fills 100%");
  assert.match(readCss(PHONE_CSS), /\.phone-mat \.pm-hp-fill \{ background: var\(--pf-health-high\);/);
});

test("the HP label sits in its own grid cell beside the bar, on the strip's paper", () => {
  const bar = phoneBar();
  assert.match(bar[2], /^\s*<strong className="pm-hp-value" aria-hidden="true">\{hpBarWords\(seat\.hp, seat\.maxHp, ghost\)\}<\/strong>$/, "the label follows the bar, outside it");
  const css = readCss(PHONE_CSS);
  const areas = /\.phone-mat \.pm-hud \{[^}]*grid-template-areas: ([^;]*);/.exec(css)[1];
  assert.match(areas, /"portrait hp hp-value side stats"/, "the label's cell is on the bar's row");
  const label = ruleOf(PHONE_CSS, ".phone-mat .pm-hp-value").body;
  assert.match(label, /grid-area: hp-value;/);
  assert.match(label, /background: transparent;/);
  assert.match(label, /color: var\(--pf-ink\);/);
  assert.doesNotMatch(label, /position: absolute|inset:/, "not placed over the bar");
  assert.doesNotMatch(css, /\.pm-hp strong/, "no label left inside the bar");
});

test("the lethal ghost keeps its danger box on the label", () => {
  const lethal = ruleOf(PHONE_CSS, ".phone-mat .pm-hp:has(> .pm-hp-ghost.is-lethal) + .pm-hp-value").body;
  assert.match(lethal, /color: var\(--pf-on-action\); background: var\(--pf-danger\);/);
});

/** The token colours a stylesheet rule's property resolves to, in light and dark. */
const resolved = (file, selector, property) => Object.fromEntries(Object.entries(THEMES).map(([theme, tokens]) => [theme, resolve(tokens, `var(${tokenOf(file, selector, property)})`).join()]));
const STATE_TOKENS = ["--pf-health-high", "--pf-health-warning", "--pf-health-critical", "--pf-danger"];

test("the phone and desktop HP tracks are neutral: none of the health or danger colours, light and dark", () => {
  for (const [file, selector] of [[PHONE_CSS, ".phone-mat .pm-hp"], [DESK_CSS, ".playtest-shell.mat-v3 .battle-hud-fighter > div > i"]]) {
    const track = resolved(file, selector, "background");
    for (const [theme, tokens] of Object.entries(THEMES)) for (const state of STATE_TOKENS) assert.notEqual(track[theme], resolve(tokens, `var(${state})`).join(), `${theme}: ${selector} track is ${state}`);
  }
});

test("the HP label reaches 4.5:1 on what is behind it, light and dark, at rest and as the K.O. tag", () => {
  const strip = /\n\.phone-mat \.pm-hud \{[^}]*background: var\((--pf-[\w-]+)\)/.exec(readCss(PHONE_CSS))[1];
  const lethal = ".phone-mat .pm-hp:has(> .pm-hp-ghost.is-lethal) + .pm-hp-value";
  const pairs = [["label on the strip", tokenOf(PHONE_CSS, ".phone-mat .pm-hp-value", "color"), strip], ["K.O. tag", tokenOf(PHONE_CSS, lethal, "color"), tokenOf(PHONE_CSS, lethal, "background")]];
  for (const [label, ink, paper] of pairs) for (const [theme, tokens] of Object.entries(THEMES)) {
    const ratio = contrast(resolve(tokens, `var(${ink})`), resolve(tokens, `var(${paper})`));
    assert.ok(ratio >= 4.5, `${theme}: ${label}, ${ink} on ${paper}, is ${ratio.toFixed(2)}:1`);
  }
});
