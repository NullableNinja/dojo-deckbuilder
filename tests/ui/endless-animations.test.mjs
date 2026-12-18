// Endless animations stay on the compositor (docs/perf/battle-baseline-2026-12.md). A loop that animates anything but
// transform, translate, rotate, scale or opacity makes the browser restyle, lay out or repaint its area every frame for
// as long as the screen is open: on the mat, every frame of a bout. KNOWN lists today's offenders, to be moved onto the
// compositor or stopped; the list may only shrink, and a new offender fails here.
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

const COMPOSITED = new Set(["transform", "translate", "rotate", "scale", "opacity"]);
const KNOWN = new Set([
  "ember-crawl", "foil-sweep", "hole-glow", "hp-buzz", "hp-critical", "hp-slosh", "lam-glare", "mat-momentum-ready",
  "paper-lines-drift", "pf-face-foil-turn", "pf-hp-critical", "pf-lab-pulse", "pf-payroll-barber", "pf-skeleton",
  "pf-tag-ready", "pf-tease-breathe", "static-crawl",
]);

const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((entry) => entry.isDirectory() ? walk(join(dir, entry.name)) : entry.name.endsWith(".css") ? [join(dir, entry.name)] : []);
const sheets = ["app", "src"].filter((dir) => existsSync(dir)).flatMap(walk).map((file) => readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\//g, ""));

/** Every @keyframes block by name: the properties it animates. */
function keyframeProperties() {
  const found = new Map();
  for (const css of sheets) for (const match of css.matchAll(/@keyframes\s+([\w-]+)\s*\{/g)) {
    let depth = 1, end = match.index + match[0].length;
    while (depth && end < css.length) { if (css[end] === "{") depth += 1; else if (css[end] === "}") depth -= 1; end += 1; }
    const body = css.slice(match.index + match[0].length, end - 1);
    found.set(match[1], new Set([...body.matchAll(/([a-z-]+)\s*:/g)].map((property) => property[1])));
  }
  return found;
}

/** The names of keyframes that some `animation` runs forever, and what each animates off the compositor. */
function endlessOffenders() {
  const properties = keyframeProperties();
  const offenders = new Map();
  for (const css of sheets) for (const declaration of css.matchAll(/animation\s*:([^;{}]*)/g)) for (const layer of declaration[1].split(",")) {
    if (!/\binfinite\b/.test(layer)) continue;
    for (const word of layer.trim().split(/\s+/)) {
      const animated = properties.get(word);
      const off = animated ? [...animated].filter((property) => !COMPOSITED.has(property)) : [];
      if (off.length) offenders.set(word, off);
    }
  }
  return offenders;
}

test("no new endless animation runs off the compositor", () => {
  const added = [...endlessOffenders()].filter(([name]) => !KNOWN.has(name)).map(([name, off]) => `${name} (${off.join(", ")})`);
  assert.deepEqual(added, [], "animate transform/translate/rotate/scale/opacity, or stop the loop");
});

test("the known list only shrinks: a loop that was fixed leaves it", () => {
  const offenders = endlessOffenders();
  assert.deepEqual([...KNOWN].filter((name) => !offenders.has(name)), []);
});

test("the HP shine moves by translate, and the paper lines hold still on the match", () => {
  const all = sheets.join("\n");
  assert.match(all, /@keyframes hp-shine \{[^}]*translate:/);
  assert.match(all, /\.site-frame--match::before \{ animation: none; \}/);
});
