// PhoneFold (app/ui/phone-fold.tsx), rendered to static markup: on a phone a long reference block folds behind a summary
// that carries its heading (so a folded page still scans); on a wider screen the block shows unchanged. Its stylesheet
// uses tokens only (both themes), keeps a 44px summary and has no green.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const source = readFileSync(join(root, "app/ui/phone-fold.tsx"), "utf8");
const rules = readFileSync(join(root, "app/ui/phone-fold.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

/** The component as plain JS, with the media query answered by `globalThis.phoneFoldIsPhone`. */
async function loadFold() {
  const { outputText } = ts.transpileModule(source, { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } });
  const dir = join(root, "node_modules/.cache/phone-fold-test");
  mkdirSync(dir, { recursive: true });
  const file = join(dir, "phone-fold.mjs");
  writeFileSync(file, outputText
    .replace(/^import\s+["']\.\/phone-fold\.css["'];?$/m, "")
    .replace(/^import\s+\{\s*useMediaQuery\s*\}\s+from\s+["']\.\/use-media-query["'];?$/m, "const useMediaQuery = () => globalThis.phoneFoldIsPhone === true;"));
  return import(pathToFileURL(file).href);
}
const { PhoneFold, PHONE_FOLD_QUERY } = await loadFold();
const render = (phone, props) => { globalThis.phoneFoldIsPhone = phone; return renderToStaticMarkup(h(PhoneFold, props, h("ol", null, h("li", null, "Declare the zone.")))); };

test("on a phone the block folds, closed, behind a summary that carries its heading and hint", () => {
  const markup = render(true, { title: "The attack, step by step", hint: "8 steps" });
  assert.match(markup, /^<details class="phone-fold"><summary><span>The attack, step by step<\/span><small>8 steps<\/small><\/summary><div class="phone-fold-body"><ol>/);
  assert.doesNotMatch(markup, /<details[^>]* open/);
});

test("on a wider screen the block shows unchanged, with no fold around it", () => {
  assert.equal(render(false, { title: "The attack, step by step" }), "<ol><li>Declare the zone.</li></ol>");
});

test("the fold is held at the phone widths the page-length budget measures", () => {
  assert.equal(PHONE_FOLD_QUERY, "(max-width: 600px)");
  for (const width of [360, 390, 412]) assert.ok(width <= 600, `${width} folds`);
});

test("the stylesheet uses tokens only, keeps a 44px summary and has no green", () => {
  assert.doesNotMatch(rules, /#[0-9a-f]{3,8}\b|rgba?\(|hsl/i, "colours come from tokens, so both themes follow");
  assert.match(rules, /\.phone-fold > summary \{[^}]*min-height: 44px/);
  assert.doesNotMatch(rules, /green|--pf-guard/i);
});
