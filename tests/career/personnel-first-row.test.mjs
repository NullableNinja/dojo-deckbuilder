// Personnel's first screen on a phone (G2, the mobile re-score): two whole folders side by side at 360px, a short
// eyebrow and the tally on one line. The geometry is measured by the shots; this pins the rules that make it.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const css = read("app/career/personnel.css");
const responsive = css.slice(css.lastIndexOf("@layer responsive"));

test("at 400px and below a folder is 130 to 140px wide, two to a row with an 8px gap", () => {
  const phone = responsive.slice(responsive.indexOf("@media (max-width: 400px)"));
  assert.match(phone, /\.personnel-cabinet\.roster-strip \{ grid-auto-columns: clamp\(130px, calc\(\(100% - 8px\) \/ 2\), 140px\); gap: 8px; padding-inline: 6px; \}/);
  assert.match(phone, /\.personnel-folder-tabs \.page-tabpanel \{ padding-inline: 6px; \}/);
  assert.match(phone, /\.personnel-folder-front \{ inset: 58% 0 0; gap: 4px; padding: 6px 8px; \}/, "the label stays whole on a narrower folder");
  // A 360px screen leaves 276px inside the shell's margins (12px each side), the page's border and padding (1px and
  // 14px), the tab panel's (2px and 6px) and the drawer's (1px and 6px): room for two 134px folders and the gap.
  const inside = 360 - 2 * (12 + 1 + 14) - 2 * (2 + 6) - 2 * (1 + 6);
  assert.ok(inside >= 2 * 130 + 8, `${inside}px holds two folders`);
});

test("on a phone the hero says Human resources and its tally is one line", () => {
  assert.match(read("app/career/personnel-page.tsx"), /<span className="eyebrow"><span className="personnel-eyebrow-full">Human resources · strictly confidential<\/span><span className="personnel-eyebrow-short">Human resources<\/span><\/span>/);
  assert.match(css, /\.personnel-eyebrow-short \{ display: none; \}/, "wider screens keep the whole eyebrow");
  const phone = responsive.slice(responsive.indexOf("@media (max-width: 600px)"));
  assert.match(phone, /\.personnel-hero \.personnel-eyebrow-full \{ display: none; \}/);
  assert.match(phone, /\.personnel-hero \.personnel-eyebrow-short \{ display: inline; \}/);
  assert.match(phone, /\.personnel-hero dl\.page-hero-tally \{ display: flex; flex-wrap: wrap;/);
  assert.match(phone, /\.personnel-finder \[role="status"\] \{ padding-inline: 8px; \}/);
});
