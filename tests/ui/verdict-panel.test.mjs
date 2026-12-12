// VerdictPanel (app/ui/verdict-panel.tsx), rendered to static markup: the region is named (by its title when it has
// one, else by its label), the stamp is decorative, the way onward sits last; its stylesheet uses tokens only (both
// themes), keeps 44px buttons, honours reduced motion and has no green.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const source = readFileSync(join(root, "app/ui/verdict-panel.tsx"), "utf8");
const css = readFileSync(join(root, "app/ui/verdict-panel.css"), "utf8");
const rules = css.replace(/\/\*[\s\S]*?\*\//g, "");

/** The component as plain JS: JSX compiled, its stylesheet dropped. */
async function loadPanel() {
  const { outputText } = ts.transpileModule(source, { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } });
  const dir = join(root, "node_modules/.cache/verdict-panel-test");
  mkdirSync(dir, { recursive: true });
  const file = join(dir, "verdict-panel.mjs");
  writeFileSync(file, outputText.replace(/^import\s+["']\.\/verdict-panel\.css["'];?$/m, ""));
  return import(pathToFileURL(file).href);
}
const { VerdictPanel } = await loadPanel();
const html = (props, ...children) => renderToStaticMarkup(h(VerdictPanel, props, ...children));

test("without a title the region is named by its label, with the eyebrow, the lines and the way onward in order", () => {
  const markup = html({ label: "The Fundamentals", eyebrow: "The Fundamentals · Stage 2", onward: h("button", { type: "button", className: "button primary" }, "Back") }, h("p", null, "Passed."));
  assert.match(markup, /^<section class="verdict-panel" aria-label="The Fundamentals">/);
  assert.ok(markup.indexOf("eyebrow") < markup.indexOf("Passed.") && markup.indexOf("Passed.") < markup.indexOf("verdict-panel-onward"));
  assert.doesNotMatch(markup, /verdict-panel-stamp|<h3/);
});

test("a title names the region instead of the label", () => {
  const markup = html({ label: "Case Files", title: "Case 3: The Copier" }, h("p", null, "Filed and closed."));
  const id = markup.match(/aria-labelledby="([^"]+)"/)?.[1];
  assert.ok(id, "labelled by the title");
  assert.match(markup, new RegExp(`<h3 id="${id}" class="verdict-panel-title">Case 3: The Copier</h3>`));
  assert.doesNotMatch(markup, /aria-label="Case Files"/);
});

test("a stamp is decorative and says whether it is settled", () => {
  const closed = html({ label: "Case Files", stamp: { text: "CASE CLOSED", settled: true } }, "x");
  assert.match(closed, /class="verdict-panel has-stamp"/);
  assert.match(closed, /<span class="verdict-panel-stamp" data-settled="true" aria-hidden="true">CASE CLOSED<\/span>/);
  assert.match(html({ label: "Case Files", stamp: { text: "STILL OPEN", settled: false } }, "x"), /data-settled="false"/);
});

test("the stylesheet: tokens only, 44px buttons, reduced motion, inside the components layer, no green", () => {
  assert.match(css, /^\/\*[\s\S]*?\*\/\s*@layer components \{/);
  assert.doesNotMatch(rules, /#[0-9a-f]{3,8}\b|rgba?\(|hsl/i, "colours come from tokens, so light and dark both follow them");
  assert.doesNotMatch(rules, /green|--pf-guard/i);
  assert.match(css, /\.verdict-panel-onward \.button \{ min-height: 44px; \}/);
  assert.match(css, /prefers-reduced-motion: reduce\) \{ \.verdict-panel-stamp \{ transform: none; \} \}/);
});
