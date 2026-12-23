// App feel, H1 and R2 (owner, Dec 21: "it feels like a webpage"): on a phone a tab takes its pages back up instead of a
// floating Top button (Desk and Field Agent pages keep Top), and the Result screen opens its sheets from list rows
// ending in a chevron, not from web-style "OPEN ›" text links.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ownerOfPage } from "../../app/shell/site-navigation.ts";
import { tabTap } from "../../app/shell/tab-tap.ts";
import { shellAppSource } from "../helpers/shell-source.mjs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const PHONES = '@media (max-width: 760px), (max-width: 1099px) and (max-height: 500px) and (orientation: landscape) {\n    :root:not([data-route-owner="desk"]):not([data-route-owner="agent"]) .back-to-top { display: none; }\n  }';

test("H1: on a phone, pages a bottom tab owns hide the Top button; Desk and Field Agent pages keep it", () => {
  const css = read("app/ui/globals.css");
  const drawn = css.indexOf("  .back-to-top { position: fixed;");
  const hidden = css.indexOf(PHONES);
  assert.ok(drawn > 0 && hidden > drawn, "the phone rule comes after the rule that sets display, so it wins in the same layer");
  // The owners come from the one place list, so the rule follows a page that moves between tabs.
  for (const page of ["rules", "manual", "bulletin", "search"]) assert.equal(ownerOfPage(page), "desk", `${page} keeps Top`);
  for (const page of ["settings", "save"]) assert.equal(ownerOfPage(page), "agent", `${page} keeps Top`);
  for (const page of ["home", "collection", "forge", "learn", "today", "fundamentals", "quickstart", "personnel", "replay"]) {
    assert.ok(!["desk", "agent"].includes(ownerOfPage(page)), `${page} has a tab to take it back up`);
  }
  assert.match(shellAppSource(), /root\.dataset\.routeOwner = ownerOfPage\(view\);/, "the owner rides on the root beside the route");
});

test("H1: the rules Top already had on phones (Rules and the Field Manual up to 600px, pinned actions) stay", () => {
  assert.match(read("app/ui/globals.css"), /:root\[data-app-route="rules"\] \.back-to-top \{ display: none; \}/);
  assert.match(read("app/learn/field-manual-page.css"), /:root\[data-app-route="manual"\] \.back-to-top \{ display: none; \}/);
});

test("H1: a tap on the tab you are under goes back to the top first, then to the hub", () => {
  assert.equal(tabTap(true, 640), "scroll-to-top", "scrolled down on a page the tab owns: back to its top");
  assert.equal(tabTap(true, 0), "go", "already at the top: on to the tab's hub");
  assert.equal(tabTap(false, 640), "go", "another tab always goes to its hub");
});

test("H1: the bar scrolls through the one page-scroll path, honours reduced motion and says so politely", () => {
  const bar = read("app/shell/shell-bar.tsx");
  assert.match(bar, /if \(tabTap\(current, pageScroll\(\)\.top\) === "go"\) \{ onNavigate\(target\); return; \}\n\s*scrollPageTo\(0, paperScrollBehavior\(\)\);/);
  assert.match(bar, /tapTab\(target, Boolean\(barCurrent\(tabs, tab\.id, route\)\)\)/, "current on its hub and on a deeper page it owns");
  assert.match(bar, /<span className="sr-only" aria-live="polite">\{announcement\}<\/span>/);
  assert.match(bar, /const BACK_TO_TOP = "Back to the top";/);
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
