// Rightmost :is() expansion. The browser files each style rule under its rightmost compound (a class, an id, a tag) and
// tries it only on elements that carry it; a rule that ends in `:is(.a, .b)` has no such key, so it is tried against
// every element on every style recalculation. On the phone mat a tap restyles about two hundred elements, and 55 such
// rules were a seventh of the matching (docs/decisions/speed-battle.md, B21). The build rewrites `X :is(.a, .b)` as
// `X .a, X .b`: the same elements, the same declarations, the same cascade position. It only does so when the result is
// certainly identical: every argument a plain compound or chain with the same specificity (so the winner of any tie is
// unchanged), nothing nested, and the :is() standing alone after a combinator. Anything else is left as written.
// Framework-free so the build plugin and the tests share it.
import postcss from "postcss";

/** Splits on commas outside brackets and quotes. */
function splitTopLevel(text) {
  const parts = [];
  let depth = 0, quote = null, start = 0;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quote) { if (char === quote) quote = null; continue; }
    if (char === '"' || char === "'") quote = char;
    else if (char === "(" || char === "[") depth += 1;
    else if (char === ")" || char === "]") depth -= 1;
    else if (char === "," && depth === 0) { parts.push(text.slice(start, index)); start = index + 1; }
  }
  parts.push(text.slice(start));
  return parts.map((part) => part.trim());
}

/** An argument simple enough to expand: compounds of tags, classes, ids and attributes, joined by combinators. */
const SIMPLE = /^(?:[a-zA-Z][\w-]*|\*)?(?:[.#][\w-]+|\[[^\]"']*(?:"[^"]*"|'[^']*')?\])*(?:\s*[>+~\s]\s*(?:[a-zA-Z][\w-]*|\*)?(?:[.#][\w-]+|\[[^\]"']*(?:"[^"]*"|'[^']*')?\])*)*$/;

/** Specificity of a simple argument as [ids, classes and attributes, tags]. */
export function specificity(selector) {
  const ids = (selector.match(/#[\w-]+/g) ?? []).length;
  const classes = (selector.match(/\.[\w-]+|\[[^\]]*\]/g) ?? []).length;
  const tags = (selector.replace(/\[[^\]]*\]/g, "").match(/(?:^|[\s>+~])([a-zA-Z][\w-]*)/g) ?? []).length;
  return [ids, classes, tags];
}

const sameSpecificity = (args) => args.every((arg) => specificity(arg).join() === specificity(args[0]).join());

/**
 * One selector with its rightmost `:is(...)` expanded into a list, or null when it cannot be expanded safely: the :is()
 * must close the selector, follow a combinator or start it, hold no nested brackets, and its arguments must be simple
 * and share one specificity.
 */
export function expandSelector(selector) {
  const match = selector.match(/^(.*?)(^|[\s>+~])\s*:is\(([^()]*)\)\s*$/s);
  if (!match) return null;
  const [, head, combinator, inner] = match;
  const args = splitTopLevel(inner);
  if (args.length < 2 || args.some((arg) => !arg || !SIMPLE.test(arg)) || !sameSpecificity(args)) return null;
  const prefix = `${head}${combinator}`;
  return args.map((arg) => `${prefix}${/[>+~]$/.test(prefix.trimEnd()) ? " " : ""}${arg}`.replace(/\s+/g, " ").trim());
}

/** The stylesheet with every safely expandable rightmost :is() expanded; the source unchanged when there is none. */
export function expandRightmostIs(css) {
  if (!css.includes(":is(")) return css;
  const root = postcss.parse(css);
  let changed = false;
  root.walkRules((rule) => {
    if (!rule.selector.includes(":is(")) return;
    let expandedHere = false;
    const selectors = rule.selectors.flatMap((selector) => {
      const expanded = expandSelector(selector);
      if (!expanded) return [selector];
      expandedHere = true;
      return expanded;
    });
    if (!expandedHere) return;
    rule.selectors = selectors;
    changed = true;
  });
  return changed ? root.toString() : css;
}
