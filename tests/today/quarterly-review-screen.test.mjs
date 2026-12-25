// The Quarterly Review on an upright phone (APP-FEEL): one screen. The panel scrolls in its body; Start, with what it
// costs and what it pays next (or Resume and Abandon), is the action row. Wider screens keep them in the panel.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const page = read("app/today/quarterly-review-page.tsx");
const panel = read("app/today/quarterly-review-panel.tsx");
const css = read("app/today/quarterly-review-phone.css");

test("the page is a PfScreen whose action row exists only while it is a screen", () => {
  assert.match(page, /<PfScreen action=\{screen \? <div ref=\{setActionRow\} className="qr-actions qr-screen-action" \/> : undefined\}>/);
  assert.match(page, /<QuarterlyReview actionRow=\{screen \? actionRow : null\} \/>/);
});

test("the panel moves Start and its lines into the row, and only those: in place when there is no row", () => {
  assert.match(panel, /export function QuarterlyReview\(\{ actionRow = null \}: \{ actionRow\?: HTMLElement \| null \} = \{\}\)/);
  const slot = panel.slice(panel.indexOf("<HostPortal host={actionRow}>"), panel.indexOf("</HostPortal>"));
  for (const piece of ['className="bout-fight qr-start"', 'className="qr-next-pay"', 'id="qr-attempt-cost"', "Abandon this attempt"]) assert.ok(slot.includes(piece), piece);
  assert.match(read("app/ui/host-portal.tsx"), /return host \? createPortal\(children, host\) : <>\{children\}<\/>;/);
});

test("the row is a .qr-actions, so Start keeps its size; upright only, unlayered after quarterly-review.css, tokens only", () => {
  assert.match(css, /@media \(max-width: 760px\) and \(min-height: 501px\)/);
  assert.doesNotMatch(css, /@layer/);
  assert.ok(page.indexOf('import "./quarterly-review-phone.css";') > -1);
  assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b|rgb\(|hsl\(/i);
});

test("shell:check measures it as a screen", () => {
  assert.match(read("scripts/check/phone-screens.mjs"), /\{ hash: "#today\/review", action: true \},/);
});
