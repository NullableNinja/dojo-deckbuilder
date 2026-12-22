// A pinned row's bar on the Daily Bout. The shell layer comes last in the cascade (index.html), and it gives
// every pinned row (div.pf-pinned-cta, app/shell/shell.css) a canvas backing, so a background or shadow a layered page
// sets on that row itself loses. Those pages name their bar in the shell's --pf-pinned-bar tokens instead. The browser
// half (the computed background in landscape, both themes) is scripts/check/pinned-docks.mjs in npm run shell:check.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const root = new URL("../../", import.meta.url).pathname;
const read = (path) => readFileSync(join(root, path), "utf8");
const cssFiles = (dir) => readdirSync(join(root, dir)).flatMap((name) => {
  const path = join(dir, name);
  return statSync(join(root, path)).isDirectory() ? cssFiles(path) : name.endsWith(".css") ? [path] : [];
});
const rule = (css, selector) => { const at = css.indexOf(`${selector} {`); assert.ok(at >= 0, selector); return css.slice(at, css.indexOf("}", at)); };

test("the shell's canvas backing gives way to a bar a pinned row names", () => {
  assert.match(rule(read("app/shell/shell.css"), "div.pf-pinned-cta"), /background: var\(--pf-pinned-bar, var\(--pf-canvas\)\); box-shadow: var\(--pf-pinned-bar-shadow, /);
});

test("the Daily Bout's sideways fight bar names its paper bar, and sets none of its own", () => {
  const daily = rule(read("app/today/daily-bout.css"), ".daily-hero-fight.pf-pinned-cta");
  assert.match(daily, /--pf-pinned-collar: 0px; --pf-pinned-bar: var\(--pf-surface\); --pf-pinned-bar-shadow: 0 6px 18px var\(--pf-shadow-ink-color\);/);
  assert.doesNotMatch(daily, /(?:^|[;{ ])(?:background|box-shadow):/, "a layered background would lose to the shell");
});

test("no layered page styles a pinned row's background or shadow directly", () => {
  for (const path of cssFiles("app").filter((file) => !file.endsWith("shell.css"))) {
    const css = read(path).replace(/\/\*[\s\S]*?\*\//g, "");
    if (!css.includes("@layer")) continue;
    for (const [, selector, body] of css.matchAll(/([^{}]*\.pf-pinned-cta[^{}]*)\{([^}]*)\}/g)) {
      assert.doesNotMatch(body, /(?:^|[;\s])(?:background|box-shadow):/, `${path}: ${selector.trim()}`);
    }
  }
});
