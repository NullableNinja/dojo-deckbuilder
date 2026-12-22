// The CSS cascade layer order: declared once in app/ui/globals.css, inline first in index.html, and first in every
// built stylesheet, so no chunk can reorder the layers.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { globalsLayerOrder, layerOrderOf, opensWithOrder, pageLayerProblem, withLayerOrder } from "../../scripts/lib/layer-order.mjs";

const names = globalsLayerOrder();

test("the designed layer order is read from the first line of app/ui/globals.css", () => {
  assert.deepEqual(names, ["reset", "tokens", "base", "components", "utilities", "responsive", "shell"]);
  assert.deepEqual(layerOrderOf("@layer a, b,c;\n.x{}"), ["a", "b", "c"]);
  assert.throws(() => layerOrderOf("@layer components { .x {} }"));
});

test("index.html declares the order inline before any stylesheet (production ranked components below reset since decision 295)", () => {
  assert.equal(pageLayerProblem(readFileSync("index.html", "utf8"), names), "");
});

test("the page check catches a stylesheet or a style block ahead of the order, or no order at all", () => {
  const order = `<style>@layer ${names.join(", ")};</style>`;
  const link = '<link rel="stylesheet" href="/assets/level-meter.css">';
  assert.equal(pageLayerProblem(`<head>${order}${link}</head>`, names), "");
  assert.match(pageLayerProblem(`<head>${link}${order}</head>`, names), /link comes before/);
  assert.match(pageLayerProblem(`<head><style>.x{}</style>${order}</head>`, names), /another <style>/);
  assert.match(pageLayerProblem(`<head>${link}</head>`, names), /no inline/);
});

test("every built stylesheet opens with the order, so no chunk can reorder the layers", () => {
  const chunk = "@layer components{.level-meter{display:grid}}";
  const fixed = withLayerOrder(chunk, names);
  assert.ok(opensWithOrder(fixed, names));
  assert.ok(fixed.endsWith(chunk));
  assert.equal(withLayerOrder(fixed, names), fixed, "applied once");
  assert.match(readFileSync("package.json", "utf8"), /node scripts\/check\/check-layer-order\.mjs/, "the build checks the built page and every stylesheet");
  assert.match(readFileSync("vite.config.ts", "utf8"), /layerOrderPlugin\(\)/, "the build plugin writes the order into every CSS file");
});

test("pages tuned under the broken order keep their intent under the designed one", () => {
  assert.match(readFileSync("app/collection/collection-page.css", "utf8"), /\.collection-heading > span \{ letter-spacing: \.04em; \}\n    \.collection-heading \.collection-earn-link \{ font-size: 13px; \}/, "the Collection's score row and its Merit link share one row down to 360px");
});
