// The stage ember (docs/decisions/light-stage-ember.md): by day the stage stays ink-navy, where the action ember is
// 2.9:1 on it and 1.9:1 on its glow, so the stage users take --pf-action-on-stage instead. Each use is held to its bar,
// computed from the token blocks of app/ui/globals.css: 3:1 for a fill or border, 4.5:1 for text or a mark that alone
// shows a state. The action brand itself and every dark colour stay as they were.
import test from "node:test";
import assert from "node:assert/strict";
import { THEMES, contrast, readCss, resolve } from "../helpers/theme-contrast.mjs";

const DAY = THEMES.light, NIGHT = THEMES.dark;
const STAGE_SURFACES = ["--pf-stage", "--pf-stage-glow", "--pf-stage-deep", "--pf-ink-panel"];
const colour = (tokens, token) => resolve(tokens, `var(${token})`);
const TEXT = 4.5, NON_TEXT = 3;

/** Each place the stage ember is drawn: its rule, the property, the token it must take, and its bar. */
const USES = [
  { use: "Home bout VS", file: "app/ui/globals.css", selector: ".bout-vs b", property: "color", token: "--pf-action-on-stage", bar: TEXT },
  { use: "Home closing Quick Duel button", file: "app/ui/globals.css", selector: ".home-final .bout-fight", property: "background", token: "--pf-action-on-stage", bar: NON_TEXT },
  { use: "phone Home feature stamp", file: "app/home/mobile-dojo-home.css", selector: ".mobile-dojo-feature-stamp", property: "background", token: "--pf-action-on-stage", bar: NON_TEXT },
  { use: "Daily Bout VS", file: "app/today/daily-bout.css", selector: ".daily-vs", property: "color", token: "--pf-action-on-stage", bar: TEXT },
  { use: "face-off VS (Ladder and Boss bouts)", file: "app/mat/face-off.css", selector: ".face-off-vs", property: "color", token: "--pf-action-on-stage", bar: TEXT },
  { use: "face-off Fight! button", file: "app/mat/face-off.css", selector: ".face-off-go", property: "background", token: "--pf-action-on-stage", bar: NON_TEXT },
  { use: "Pack Counter open button", file: "app/collection/pack-counter.css", selector: ".pack-counter-hero .button.pack-counter-open", property: "background", token: "--pf-action-on-stage", bar: NON_TEXT },
  { use: "Story dock and stage buttons", file: "app/story/story.css", selector: ".saga-dock, .saga-sheet-actions.is-docked, .saga-stage", property: "--saga-action", token: "--pf-action-on-stage", bar: NON_TEXT },
  { use: "Story autopilot mode that is on", file: "app/story/story.css", selector: ".saga-autopilot-mode.is-on", property: "background", token: "--saga-action", bar: TEXT },
];

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** True when a rule with exactly this selector sets the property to var(token). */
const takes = (file, selector, property, token) => new RegExp(`(?:^|[}\\s])${escape(selector)}\\s*\\{[^}]*(?:^|[;{\\s])${escape(property)}:\\s*var\\(${escape(token)}[,)]`, "m").test(readCss(file));

test("each stage use takes the stage ember, not the action brand", () => {
  for (const { use, file, selector, property, token } of USES) assert.ok(takes(file, selector, property, token), `${use}: ${selector} takes its ${property} from ${token} in ${file}`);
});

test("by day the stage ember reaches each use's bar on the stage, its glow, its deep end and the ink panel", () => {
  for (const { use, bar } of USES) for (const surface of STAGE_SURFACES) {
    const value = contrast(colour(DAY, "--pf-action-on-stage"), colour(DAY, surface));
    assert.ok(value >= bar, `light: ${use}, --pf-action-on-stage on ${surface}, is ${value.toFixed(2)}:1 (needs ${bar}:1)`);
  }
});

test("the words on a stage ember fill read at 4.5:1, light and dark", () => {
  for (const [theme, tokens] of Object.entries(THEMES)) {
    const value = contrast(colour(tokens, "--pf-on-action-on-stage"), colour(tokens, "--pf-action-on-stage"));
    assert.ok(value >= TEXT, `${theme}: --pf-on-action-on-stage on --pf-action-on-stage is ${value.toFixed(2)}:1`);
  }
});

/** The light accent rows of globals.css: accent name to its --pf-action. */
function lightAccents() {
  const css = readCss("app/ui/globals.css");
  return [...css.matchAll(/^ {2}:root\[data-accent="([\w-]+)"\] \{ --pf-action: (#[0-9a-f]{6});/gm)].map(([, name, action]) => [name, action]);
}

test("another accent by day lights its own hue for the stage, at 4.5:1 on every stage surface", () => {
  const rule = /:root\[data-accent\]:not\(\[data-accent="ember"\], \[data-theme="dark"\]\) \{ --pf-action-on-stage: ([^;]+); \}/.exec(readCss("app/ui/globals.css"));
  assert.ok(rule, "globals.css lights the stage ember for the other accents by day");
  const accents = lightAccents();
  assert.ok(accents.length >= 6, `the accent rows are read (${accents.length})`);
  for (const [name, action] of accents) {
    const tokens = { ...DAY, "--pf-action": action, "--pf-action-on-stage": rule[1] };
    for (const surface of STAGE_SURFACES) {
      const value = contrast(colour(tokens, "--pf-action-on-stage"), colour(tokens, surface));
      assert.ok(value >= TEXT, `light ${name}: the stage ember on ${surface} is ${value.toFixed(2)}:1`);
    }
    const words = contrast(colour(tokens, "--pf-on-action-on-stage"), colour(tokens, "--pf-action-on-stage"));
    assert.ok(words >= TEXT, `light ${name}: the words on its stage ember are ${words.toFixed(2)}:1`);
  }
});

test("the action brand is unchanged, and at night the stage ember is today's ember exactly", () => {
  assert.equal(DAY["--pf-action"], "#bf4630", "the day's action ember is the brand, untouched");
  assert.equal(DAY["--pf-on-action"], "#fffaf0", "cream still goes on the brand ember off the stage");
  assert.deepEqual(colour(NIGHT, "--pf-action-on-stage"), colour(NIGHT, "--pf-action"));
  assert.deepEqual(colour(NIGHT, "--pf-on-action-on-stage"), colour(NIGHT, "--pf-on-action"));
});
