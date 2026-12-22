// State colours come from the tokens (W1-23, prioritised parts): one HP colour system (the --pf-health-* tiers on the
// phone, the table and the result), one disabled-button rule, the review meter in brass, no Tag Team green, and the scene
// reveal's "Leaving" line in the stage cream token. After the lead's review: the non-text contrast of the Guarded glyph,
// the review meter and the result's HP tiers (3:1, light and dark, from the token values), an accent-proof Burning
// colour, and the Rushed and Creased looks kept. After the second review: no local disabled opacity anywhere, the empty
// review meter's edge, the boss HP in the health tiers. Every rule is read from the source, as the other CSS tests do.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { execFileSync } from "node:child_process";
import { THEMES, assertThreeToOne, ruleOf, tokenOf } from "../helpers/theme-contrast.mjs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

test("the table's HP bar uses the health tiers and no literal colours", () => {
  const css = read("app/mat/hp-bar.css");
  assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b|rgba?\(/i);
  for (const tier of ["healthy", "warning", "critical"]) assert.match(css, new RegExp(`hp-tier-${tier}[^{]*em\\.hp-fill \\{ background: var\\(--pf-health-`));
  assert.doesNotMatch(css, /hp-(rushed|creased|shocked|soaked|bleeding|burning|poisoned|frozen)[^{]*em\.hp-fill \{ background/, "statuses keep their decoration layers, not their own fill");
  assert.match(css, /hp-guarded[^{]*\{ outline: 2px solid var\(--pf-guard\)/);
});

test("the desktop HUD's HP track is a token, not a literal red-brown \"damage\" colour", () => {
  const { body } = ruleOf("app/mat/mat.css", ".playtest-shell.mat-v3 .battle-hud-fighter > div > i", "background");
  assert.doesNotMatch(body, /#[0-9a-f]{3,8}\b|rgba?\(/i);
  assert.match(body, /background: var\(--pf-board-charcoal\)/, "the neutral track the result screen uses");
});

test("the result's HP bar takes its tier's health colour", () => {
  assert.match(read("app/result/match-result.css"), /\.mr-hp-bar\.hp-tier-critical i \{ background: var\(--pf-health-critical\)/);
  assert.match(read("app/result/match-result.tsx"), /className=\{`mr-hp-bar hp-tier-\$\{healthTier\(/);
});

test("one disabled-button rule, in tokens, and no local opacity copies", () => {
  const globals = read("app/ui/globals.css");
  assert.doesNotMatch(globals, /\.button:disabled/);
  assert.match(globals, /:is\(\.button, \.bout-fight\):is\(:disabled, \[aria-disabled="true"\]\) \{ color: var\(--pf-muted\); background: var\(--pf-surface-dim\); border: 1\.5px dashed var\(--pf-line-strong\);/);
  for (const file of ["app/forge/card-forge.css", "app/replay/incident-report.css", "app/replay/replay-page.css", "app/learn/fundamentals.css"]) assert.doesNotMatch(read(file), /\.button:disabled/, file);
});

test("Tag Team is not green, and the green accent is gone", () => {
  assert.doesNotMatch(read("app/learn/reference-pages.tsx"), /"green"/);
  assert.doesNotMatch(read("app/ui/detail-modal.tsx"), /"green"/);
  assert.doesNotMatch(read("app/ui/globals.css"), /accent-green/);
});

test("the scene reveal's Leaving line and the review meter use tokens", () => {
  assert.doesNotMatch(read("app/mat/mat.css").match(/\.scene-reveal-previous \{[^}]*\}/)[0], /rgba\(/);
  assert.match(read("app/today/quarterly-review.css"), /::-webkit-progress-value \{ background: var\(--pf-brass-text\)/);
});

test("the Guarded shield's glyph reaches 3:1 on the guard colour in both themes", () => {
  const shield = "  .hp-shield";
  assertThreeToOne([["the shield glyph", tokenOf("app/mat/hp-bar.css", shield, "color"), tokenOf("app/mat/hp-bar.css", shield, "background")]]);
});

test("the review meter's fill reaches 3:1 on its track in both themes", () => {
  const file = "app/today/quarterly-review.css";
  const track = tokenOf(file, ".qr-next-reward progress::-webkit-progress-bar", "background");
  assertThreeToOne(["::-webkit-progress-value", "::-moz-progress-bar"].map((part) => [part, tokenOf(file, `.qr-next-reward progress${part}`, "background"), track]));
});

test("every tier of the result's HP bar reaches 3:1 on its track in both themes", () => {
  const file = "app/result/match-result.css";
  const track = tokenOf(file, "  .mr-hp-bar", "background");
  assertThreeToOne(["  .mr-hp .mr-hp-bar i", "  .mr-hp .mr-hp-bar.hp-tier-warning i", "  .mr-hp .mr-hp-bar.hp-tier-critical i"].map((tier) => [tier.trim(), tokenOf(file, tier, "background"), track]));
});

test("Burning takes a status colour that the accent setting does not recolour", () => {
  const css = read("app/mat/hp-bar.css");
  assert.doesNotMatch(css, /--pf-action/, "the accent recolours --pf-action (teal under Guard)");
  for (const layer of [/\.hp-flames \{[^}]*var\(--pf-status-fire\)/, /\.hp-sparks i \{[^}]*var\(--pf-status-fire\)/]) assert.match(css, layer);
  for (const theme of Object.values(THEMES)) assert.match(theme["--pf-status-fire"] ?? "", /^#[0-9a-f]{6}$/i);
  assert.match(read("app/ui/globals.css").match(/ {2}:root\[data-theme="dark"\] \{[\s\S]*?\n {2}\}/)[0], /--pf-status-fire:/, "a dark value of its own");
  assert.doesNotMatch(read("app/ui/globals.css"), /data-accent[^{]*\{[^}]*--pf-status-fire/);
});

test("the Forge's blocked Save is not dimmed a second time", () => {
  assert.doesNotMatch(read("app/forge/card-forge.css"), /\.forge-dock-main\[aria-disabled="true"\]/);
});

test("Rushed and Creased keep a look on the table's HP bar, drawn in tokens over the tier fill", () => {
  const css = read("app/mat/hp-bar.css");
  for (const mood of ["rushed", "creased"]) assert.match(css, new RegExp(`hp-${mood} \\.hp-row > i > em\\.hp-fill::before \\{ background: [^}]*var\\(--pf-`), mood);
});

test("the phone HUD portrait casts the printed-object shadow", () => {
  assert.match(read("app/mat/hp-bar.css"), /\.hud-portrait \{[^}]*box-shadow: 2px 2px 0 var\(--pf-object-shadow\)/);
});

const tracked = (glob) => execFileSync("git", ["ls-files", glob], { cwd: new URL("../..", import.meta.url), encoding: "utf8" }).split("\n").filter(Boolean);

/** Every class that shares a className with .button or .bout-fight somewhere in the app's markup. */
function buttonClasses() {
  const classes = new Set(["button", "bout-fight"]);
  for (const file of tracked("app/**/*.tsx")) for (const match of readFileSync(new URL(`../../${file}`, import.meta.url), "utf8").matchAll(/className=\{?["`]([^"`]*)["`]/g)) {
    const names = match[1].split(/[\s${}]+/).filter(Boolean);
    if (names.includes("button") || names.includes("bout-fight")) names.forEach((name) => classes.add(name));
  }
  for (const modifier of ["primary", "ghost"]) classes.delete(modifier);
  return classes;
}

test("no stylesheet dims a disabled button with its own opacity: the shared rule is the one disabled look", () => {
  const classes = buttonClasses();
  const offenders = [];
  for (const file of tracked("app/**/*.css")) {
    if (file === "app/ui/globals.css") continue;
    for (const [, selector, body] of read(file).matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      if (!/:disabled|\[aria-disabled/.test(selector) || !/(?:^|[;\s])opacity\s*:/.test(body)) continue;
      if ([...selector.matchAll(/\.([\w-]+)/g)].some(([, name]) => classes.has(name))) offenders.push(`${file}: ${selector.trim()}`);
    }
  }
  assert.deepEqual(offenders, []);
});

test("the Field Test's reward button lifts only while it is live", () => {
  const ladder = read("app/ladder/ladder.css");
  assert.doesNotMatch(ladder, /\.field-reward-accept, \.field-rest \.button \{[^}]*box-shadow/, "an unlayered shadow beats the shared flat disabled look");
  assert.match(ladder, /:is\(\.field-reward-accept, \.field-rest \.button\):not\(:disabled\) \{ box-shadow: var\(--pf-shadow-paper\); \}/);
});

test("the Forge's Gold Star spend takes the shared disabled look when it is blocked", () => {
  assert.doesNotMatch(read("app/forge/card-forge.css"), /(^|\n)\.forge-gold-spend \{[^}]*(background|border|box-shadow):/, "its live brass is for the live button only");
  assert.match(read("app/forge/card-forge.css"), /\.forge-gold-spend:not\(\[aria-disabled="true"\]\) \{[^}]*background: var\(--pf-brass-soft\)/);
});

test("the empty review meter shows its edge: the border reaches 3:1 on the scorecard in both themes", () => {
  const file = "app/today/quarterly-review.css";
  const border = /border: [\d.]+px solid var\((--pf-[\w-]+)\)/.exec(ruleOf(file, ".qr-next-reward progress").body);
  assert.ok(border, "the meter has a token border");
  assertThreeToOne([["the meter's border on its card", border[1], tokenOf(file, ".qr-scorecard", "background")]]);
});

test("the Boss HP bars take the health tiers on a dark track, 3:1 in both themes", () => {
  for (const [file, block, markup] of [["app/mat/boss-v3.css", "boss-v3-hp", "app/mat/boss-v3-strip.tsx"], ["app/mat/boss-telegraph.css", "boss-v2-hp", "app/mat/boss-telegraph.tsx"]]) {
    assert.doesNotMatch(read(file), new RegExp(`\\.${block}-fill \\{[^}]*--pf-action`), file);
    assert.match(readFileSync(new URL(`../../${markup}`, import.meta.url), "utf8"), new RegExp(`className=\\{\`${block} hp-tier-\\$\\{healthTier\\(`), markup);
    const track = tokenOf(file, `  .${block}`, "background");
    assertThreeToOne(["healthy", "warning", "critical"].map((tier) => [`${block} ${tier}`, tokenOf(file, `  .${block}.hp-tier-${tier} .${block}-fill`, "background"), track]));
  }
});

test("the Instant Replay note sits on its own function", () => {
  assert.match(readFileSync(new URL("../../app/result/match-result.tsx", import.meta.url), "utf8"), /\/\*\* The Instant Replay page[^\n]*\*\/\nfunction watchOnReplayPage\(/);
});
