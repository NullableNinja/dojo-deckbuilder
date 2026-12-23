// Local browser checks lay out with CI's fonts (scripts/check/ci-fonts.mjs, decision B43): the app's system font
// fallbacks resolve as on CI's runner, so a layout that only fits a narrower local font fails here before it fails in CI.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { CI_FONTS, ciFontEnv, ciFontsConfig, fontDrift, fontNotice, stackFamilies } from "../../scripts/check/ci-fonts.mjs";

const CSS = `@font-face { font-family: "Lilita One"; src: url(x.woff2); }
:root { --pf-display: "Lilita One", "Trebuchet MS", system-ui, sans-serif; --pf-mono: "SFMono-Regular", "Liberation Mono", monospace; --pf-gap: 4px; }`;

test("the families checked are the stacks' system fonts and generics, never the web fonts the site ships", () => {
  assert.deepEqual(stackFamilies(CSS), ["Trebuchet MS", "system-ui", "sans-serif", "SFMono-Regular", "Liberation Mono", "monospace"]);
  const real = stackFamilies();
  for (const family of ["system-ui", "sans-serif", "monospace"]) assert.ok(real.includes(family), `globals.css falls back to ${family}`);
  assert.ok(!real.includes("Lilita One"), "a web font is the same everywhere");
});

test("drift names each generic that resolves differently and each named font one side lacks", () => {
  const ci = { generic: { "system-ui": "DejaVu Sans", monospace: "DejaVu Sans Mono" }, installed: ["Liberation Sans"] };
  assert.deepEqual(fontDrift({ generic: { "system-ui": "Inter", monospace: "DejaVu Sans Mono" }, installed: ["Liberation Mono"] }, ci), [
    "system-ui is Inter (CI: DejaVu Sans)", "Liberation Mono is installed (not on CI)", "Liberation Sans is missing (installed on CI)",
  ]);
  assert.deepEqual(fontDrift({ generic: { "system-ui": "DejaVu Sans", monospace: "DejaVu Sans Mono" }, installed: ["Liberation Sans"] }, ci), []);
});

test("the fontconfig file keeps the system's, puts CI's font first for each generic, and hides the fonts CI lacks", () => {
  const config = ciFontsConfig({ generic: {}, installed: ["Liberation Mono", "A&B"] }, { generic: { "system-ui": "DejaVu Sans" }, installed: [] });
  assert.match(config, /<include ignore_missing="yes">\/etc\/fonts\/fonts\.conf<\/include>/);
  assert.match(config, /<test qual="any" name="family"><string>system-ui<\/string><\/test><edit name="family" mode="prepend" binding="strong"><string>DejaVu Sans<\/string><\/edit>/);
  assert.match(config, /<rejectfont>[\s\S]*<string>Liberation Mono<\/string>[\s\S]*<string>A&amp;B<\/string>[\s\S]*<\/rejectfont>/);
});

test("on CI, and when asked for this machine's own fonts, the browser's environment is left as it is", () => {
  const ci = { ...process.env, CI: "true" };
  assert.equal(ciFontEnv(ci).env, ci);
  const own = { ...process.env, CI: "", PAPER_FU_LOCAL_FONTS: "1" };
  assert.equal(ciFontEnv(own).env, own);
  assert.match(ciFontEnv(own).note, /this machine's own/);
});

test("CI's table names every generic the stacks fall back to, and the shell check launches its browser with it", () => {
  for (const family of stackFamilies().filter((name) => ["system-ui", "sans-serif", "serif", "monospace"].includes(name))) assert.ok(CI_FONTS.generic[family], family);
  const check = readFileSync("scripts/check/shell-check.mjs", "utf8");
  assert.match(check, /const fonts = ciFontEnv\(\);\nconsole\.log\(fontNotice\(fonts\)\);\nconst browser = await chromium\.launch\(\{ env: fonts\.env \}\);/);
});

test("on GitHub Actions a drifted runner is a warning annotation, never a failure; otherwise a plain line", () => {
  const drifted = { note: "CI fonts drifted from scripts/check/ci-fonts.json: system-ui is Inter (CI: DejaVu Sans)", drifted: true };
  assert.equal(fontNotice(drifted, { GITHUB_ACTIONS: "true" }), `::warning title=CI fonts::${drifted.note}`);
  assert.equal(fontNotice(drifted, {}), drifted.note, "a local run prints the line");
  assert.equal(fontNotice({ note: "fonts: CI's own", drifted: false }, { GITHUB_ACTIONS: "true" }), "fonts: CI's own");
  const ci = ciFontEnv({ ...process.env, CI: "true" });
  assert.equal(typeof ci.drifted, "boolean", "on CI the result says whether the runner drifted");
});
