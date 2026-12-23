// The phone held sideways (docs/decisions/sideways-hand-sheets.md): a wider hand column, Hand list at the foot of the
// action column, and every sheet of the mat as a full-height right-hand panel. Pins where those rules apply: on phones
// held sideways only, never on a tablet (Mat-2 owns tablet-mat.css), and the card detail only as the mat opens it, so
// the Card Library keeps its own layout. And a fighter's name: up to two lines, never an ellipsis.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SIDEWAYS_PHONE_QUERY } from "../../app/mat/sideways-phone.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const STYLESHEETS = ["app/mat/phone-mat.css", "app/mat/choice-dialog.css", "app/cards/card-inspector.css"];

/** Each top-level `@media` block of a stylesheet: its query and its body (comments removed). */
function mediaBlocks(css) {
  const plain = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const blocks = [];
  for (const match of plain.matchAll(/@media ([^{]+)\{/g)) {
    let depth = 1, at = match.index + match[0].length;
    while (depth > 0 && at < plain.length) { depth += plain[at] === "{" ? 1 : plain[at] === "}" ? -1 : 0; at += 1; }
    blocks.push({ query: match[1].trim(), body: plain.slice(match.index + match[0].length, at - 1) });
  }
  return blocks;
}

/** Whether a query of `(feature: value)` terms joined by `and` (a comma for or) matches a screen. */
function matches(query, { width, height }) {
  const term = (feature, value) => ({
    orientation: () => value === (width > height ? "landscape" : "portrait"),
    "max-height": () => height <= parseFloat(value),
    "max-width": () => width <= parseFloat(value),
    "min-width": () => width >= parseFloat(value),
  })[feature]();
  return query.split(",").some((alternative) => [...alternative.matchAll(/\(([a-z-]+): ([^)]+)\)/g)].every(([, feature, value]) => term(feature, value.trim())));
}

const PHONES_SIDEWAYS = [[667, 375], [740, 360], [844, 390], [915, 412], [932, 430]];
const TABLETS = [[1180, 820], [820, 1180], [1024, 768], [768, 1024], [1366, 1024]];
const sidewaysBlocks = STYLESHEETS.flatMap((path) => mediaBlocks(read(path)).filter((block) => /max-width: \d+px/.test(block.query) && /orientation: landscape/.test(block.query) && !/,/.test(block.query)).map((block) => ({ path, ...block })));

test("the sideways query takes every phone held sideways and no tablet, either way up", () => {
  for (const [width, height] of PHONES_SIDEWAYS) assert.ok(matches(SIDEWAYS_PHONE_QUERY, { width, height }), `${width}x${height}`);
  for (const [width, height] of TABLETS) assert.ok(!matches(SIDEWAYS_PHONE_QUERY, { width, height }), `${width}x${height} is a tablet`);
  assert.ok(!matches(SIDEWAYS_PHONE_QUERY, { width: 390, height: 844 }), "a phone held upright");
});

test("each stylesheet writes the shared query, and nothing else of the sideways sheets reaches a tablet", () => {
  for (const path of STYLESHEETS) assert.ok(sidewaysBlocks.some((block) => block.path === path && block.query === SIDEWAYS_PHONE_QUERY), `${path} has a block on the shared query`);
  for (const block of sidewaysBlocks) {
    for (const [width, height] of TABLETS) assert.ok(!matches(block.query, { width, height }), `${block.path} "${block.query}" reaches ${width}x${height}`);
  }
});

test("the new layout lives only inside those blocks", () => {
  const scoped = sidewaysBlocks.map((block) => block.body).join("\n");
  const marks = ["minmax(300px, 60%)", "minmax(0, 1fr) 164px", ".pm-dock-list", "border-left: 4px solid var(--pf-action)", "place-items: stretch end", '[data-host="mat"]'];
  for (const mark of marks) assert.ok(scoped.includes(mark), `${mark} is in a sideways block`);
  for (const path of STYLESHEETS) {
    const outside = mediaBlocks(read(path)).filter((block) => !sidewaysBlocks.some((one) => one.path === path && one.query === block.query)).map((block) => block.body).join("\n");
    const unscoped = read(path).replace(/\/\*[\s\S]*?\*\//g, "").replace(/@media [^{]+\{(?:[^{}]|\{[^{}]*\})*\}/g, "");
    for (const mark of marks) assert.ok(!outside.includes(mark) && !unscoped.includes(mark), `${path}: ${mark} appears outside the sideways blocks`);
  }
});

test("the smallest sideways phone gives the field less, and only that phone", () => {
  const smallest = sidewaysBlocks.find((block) => block.path === "app/mat/phone-mat.css" && block.query !== SIDEWAYS_PHONE_QUERY);
  assert.ok(smallest, "a block for the smallest sideways phones");
  assert.ok(matches(smallest.query, { width: 667, height: 375 }), "667x375");
  for (const [width, height] of [[740, 360], [844, 390], [915, 412]]) assert.ok(!matches(smallest.query, { width, height }), `${width}x${height}`);
});

test("the card detail changes only as the mat opens it: the Card Library keeps its layout", () => {
  const block = sidewaysBlocks.find((one) => one.path === "app/cards/card-inspector.css");
  const selectors = [...block.body.matchAll(/([^{}]+)\{[^{}]*\}/g)].map(([, selector]) => selector.trim());
  assert.ok(selectors.length > 0);
  for (const selector of selectors) assert.ok(selector.split(",").every((one) => one.includes('[data-host="mat"]')), `${selector} is scoped to the mat`);
  assert.match(read("app/mat/match-table.tsx"), /<CardInspector card=\{inspected .* host="mat" /);
  for (const host of ["app/cards/printing-page.tsx", "app/collection/pack-card-dossier.tsx"]) assert.doesNotMatch(read(host), /host=/, `${host} keeps the Library's layout`);
});

test("a fighter's name has the strip's first row held sideways, up to three lines, never an ellipsis", () => {
  const block = sidewaysBlocks.find((one) => one.path === "app/mat/phone-mat.css" && one.query === SIDEWAYS_PHONE_QUERY);
  const rule = (selector) => block.body.match(new RegExp(`${selector.replace(/[.>]/g, "\\$&")} \\{([^}]*)\\}`))?.[1] ?? "";
  const name = rule(".phone-mat .pm-hud .pm-hud-name > b");
  assert.match(name, /flex: 1 0 100%;/, "the name has a line of its own; the effect chips wrap under it");
  assert.match(name, /max-height: 3lh;/, "up to three lines");
  assert.match(name, /white-space: normal;/, "it wraps");
  assert.doesNotMatch(name, /line-clamp|overflow-wrap/, "no ellipsis, and no word broken mid-word");
  assert.match(rule(".phone-mat .pm-hud .pm-hud-name"), /flex-wrap: wrap;/);
  assert.match(block.body, /\.phone-mat \.pm-hud \{ grid-template-areas: "portrait name name name stats"/, "the name has the strip's first row");
  assert.match(read("app/mat/phone-mat.tsx"), /<p className="pm-hud-name" title=\{title\}>/, "the full name is the line's title");
});

test("the mat's card detail keeps its card whole, clear of the star row", () => {
  const block = sidewaysBlocks.find((one) => one.path === "app/cards/card-inspector.css");
  assert.match(block.body, /\[data-host="mat"\] \.card-inspector-card-wrap \{ max-height: none; \}/);
});

test("Hand list moves to the dock held sideways, except while Auto plays or a card stands", () => {
  const tsx = read("app/mat/phone-mat.tsx");
  // One dock choice decides both which dock renders and where Hand list lives, so no dock but PhoneDock can hide it.
  assert.match(tsx, /const listInDock = useMediaQuery\(SIDEWAYS_PHONE_QUERY\) && dock === "phone";/);
  assert.equal(tsx.match(/<PhoneDock /g)?.length, 1, "PhoneDock renders in one place");
  assert.match(tsx, /dock === "auto" \? <footer[^\n]*\n\s*: <PhoneDock /, "PhoneDock is the dock whenever the dock choice is not Auto's bar");
  assert.match(tsx, /listButton=\{!listInDock\}/);
  assert.match(tsx, /onList=\{listInDock && !selected \? openList : undefined\}/);
  const dock = tsx.slice(tsx.indexOf("function PhoneDock("), tsx.indexOf("// ---------- Menu"));
  assert.ok(dock.indexOf("pm-dock-list") < dock.indexOf("<DockRow"), "Hand list comes before the answers, so tab order follows the column");
});
