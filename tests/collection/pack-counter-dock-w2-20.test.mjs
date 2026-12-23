// W2-20 follow-up: on a 390×844 phone the Pack Counter's one action ("Open for 1 ticket") sat below the fold. On phones,
// upright or on their side, it now rides pinned above the tab bar at the shell's one pinned bottom (--pf-pinned-bottom,
// W1-07) while the counter is on screen; tablets and desktops keep it in flow.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const counter = read("app/collection/pack-counter.tsx");
const css = read("app/collection/pack-counter.css");

test("the open button is the page's pinned action, or a phone screen's action row (app feel #1)", () => {
  assert.match(counter, /className=\{`button primary pack-counter-open\$\{pinned \? " pf-pinned-cta" : ""\}\$\{/);
  assert.match(counter, /\{inHero && <OpenButton action=\{action\} onAct=\{onAct\} pinned \/>\}/, "in the hero it pins as before");
  assert.match(counter, /<PfScreen action=\{screen \? <OpenButton action=\{action\} onAct=\{act\} \/> : undefined\}>\{body\}<\/PfScreen>/, "on a phone screen it is the action row, never pinned; one tree in both layouts");
});

test("phones pin it at the shared bottom, upright and on their side; the hero clips instead of hiding", () => {
  const block = css.slice(css.indexOf("@media (max-width: 760px), (max-height: 500px) and (orientation: landscape)"));
  assert.ok(block.length > 0, "one query for upright and landscape phones");
  assert.match(block, /\.pack-counter-hero \{ overflow: clip; \}/, "overflow: hidden would make the hero a scroller and stop the sticky button");
  assert.match(block, /\.pack-counter-open \{ position: sticky; bottom: var\(--pf-pinned-bottom\); z-index: 3;/);
  assert.doesNotMatch(css, /\.pack-counter-open \{[^}]*bottom: \d/, "no private bottom: the shell's rule only");
});
