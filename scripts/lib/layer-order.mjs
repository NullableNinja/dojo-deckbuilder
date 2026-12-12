// The cascade-layer order (the first line of app/ui/globals.css) must be declared before any stylesheet in production.
// The minifier drops a bare order statement, and a shared chunk that opens with "@layer components" can be linked
// ahead of the main CSS, which would rank components below reset and base in production only (mobile-fix-20).
// Framework-free so the build plugin, the post-build check and the tests share it.
import { readFileSync } from "node:fs";

const ORDER_LINE = /^@layer\s+([a-z-]+(?:\s*,\s*[a-z-]+)+)\s*;/;

/** The layer names, in order, from the first line of a stylesheet (app/ui/globals.css). */
export function layerOrderOf(css) {
  const match = css.trimStart().match(ORDER_LINE);
  if (!match) throw new Error("The stylesheet does not open with an @layer order statement.");
  return match[1].split(",").map((name) => name.trim());
}

export const layerStatement = (names) => `@layer ${names.join(",")};`;

/** Whether a stylesheet opens with exactly this order statement (spaces ignored). */
export const opensWithOrder = (css, names) => css.trimStart().replace(/\s+/g, "").startsWith(layerStatement(names).replace(/\s+/g, ""));

/** A stylesheet with the order statement first (unchanged when it already opens with it). */
export const withLayerOrder = (css, names) => (opensWithOrder(css, names) ? css : `${layerStatement(names)}\n${css}`);

/**
 * Whether a built page declares the order in an inline <style> before its first stylesheet link or style block.
 * Returns the problem in words, or "" when the page is right.
 */
export function pageLayerProblem(html, names) {
  const end = html.search(/<\/head>/i);
  const head = end < 0 ? html : html.slice(0, end);
  const statement = layerStatement(names).replace(/\s+/g, "");
  const styles = [...head.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)];
  const order = styles.find((style) => style[1].replace(/\s+/g, "") === statement);
  if (!order) return "no inline <style> declaring the layer order";
  const firstLink = head.search(/<link[^>]+rel=["']?stylesheet/i);
  if (firstLink >= 0 && firstLink < order.index) return "a stylesheet link comes before the layer order";
  if (styles[0] !== order) return "another <style> comes before the layer order";
  return "";
}

export const globalsLayerOrder = (root = process.cwd()) => layerOrderOf(readFileSync(`${root}/app/ui/globals.css`, "utf8"));

/** Vite plugin: every emitted CSS file opens with the order, so whichever loads first sets the designed order. */
export function layerOrderPlugin() {
  let names = [];
  return {
    name: "paper-fu-layer-order",
    apply: "build",
    configResolved(config) { names = globalsLayerOrder(config.root); },
    generateBundle(_options, bundle) {
      for (const file of Object.values(bundle)) {
        if (file.type === "asset" && file.fileName.endsWith(".css")) file.source = withLayerOrder(String(file.source), names);
      }
    },
  };
}
