// App feel, H1 and R2 (owner, Dec 21: "it feels like a webpage"): phones have no floating Top button, and the
// Result screen opens its sheets from list rows ending in a chevron, not from web-style "OPEN ›" text links.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const PHONES = "@media (max-width: 760px), (max-width: 1099px) and (max-height: 500px) and (orientation: landscape) {\n    .back-to-top { display: none; }\n  }";

test("H1: phones, upright and sideways, hide the Top button, after the rule that draws it", () => {
  const css = read("app/ui/globals.css");
  const drawn = css.indexOf("  .back-to-top { position: fixed;");
  const hidden = css.indexOf(PHONES);
  assert.ok(drawn > 0, "the Top button's own rule");
  assert.ok(hidden > drawn, "the phone rule comes after the rule that sets display, so it wins in the same layer");
});

test("H1: tapping the tab you are on still takes you to the top, so phones lose nothing", () => {
  const bar = read("app/shell/shell-bar.tsx");
  assert.match(bar, /onClick=\{\(event\) => routeClick\(event, \(\) => onNavigate\(target\)\)\}/, "every page tab navigates, the current one too");
  const app = read("app/shell/companion-app.tsx");
  const goRoute = app.slice(app.indexOf("const goRoute = "), app.indexOf("const goTo = "));
  assert.match(goRoute, /window\.scrollTo\(\{ top: 0,/, "a tab tap scrolls to the top");
});

test("H1: the phone-only Top rules it replaces are gone", () => {
  assert.doesNotMatch(read("app/ui/globals.css"), /:root\[data-app-route="rules"\] \.back-to-top/);
  assert.doesNotMatch(read("app/learn/field-manual-page.css"), /\.back-to-top/);
});

test("R2: the receipt ends in a full-width row with a chevron, not a text link", () => {
  const page = read("app/result/match-result.tsx");
  assert.match(page, /className="mr-receipt-more" onClick=\{\(event\) => onOpen\(event\.currentTarget\)\}><span>\{label\}<\/span><span className="mr-row-chevron" aria-hidden="true">›<\/span><\/button>/);
  const css = read("app/result/match-result.css");
  const row = css.slice(css.indexOf("  .mr-receipt-more {"), css.indexOf("  .mr-receipt-more .mr-row-chevron"));
  assert.match(row, /display: flex;[^}]*justify-content: space-between;/, "label left, chevron right");
  assert.match(row, /min-height: 48px;/, "a thumb-sized row");
  assert.match(row, /margin: 3px calc\(-1 \* var\(--mr-receipt-pad-x\)\) -8px;/, "edge to edge of the receipt");
  assert.match(row, /border-top: 1\.5px solid var\(--pf-line\);/);
  assert.match(css, /\.mr-receipt-more:focus-visible \{ outline-offset: -4px; \}/, "the clipped receipt never cuts the focus ring");
});

test("R2: the Incident Report folder ends in a chevron; its name still says it opens the report", () => {
  const page = read("app/result/match-result.tsx");
  assert.doesNotMatch(page, /Open <span>›<\/span>/);
  assert.doesNotMatch(read("app/result/match-result.css"), /\.mr-folder-open/);
  const folder = page.slice(page.indexOf('className="mr-folder mr-headline-takeaway"'), page.indexOf("</button>}", page.indexOf("mr-headline-takeaway")));
  assert.match(folder, /aria-label=\{`Incident Report\. What decided it: \$\{decided\} Open the report\.`\}/);
  assert.match(folder, /<span className="mr-row-chevron" aria-hidden="true">›<\/span>/);
});
