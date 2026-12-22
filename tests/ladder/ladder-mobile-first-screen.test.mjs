// Mobile re-score LD1/LD2 (Dec 22): on a portrait phone the Ladder puts its task on screen one. The pre-run roster's
// chosen card clears the pinned Clock in bar at 360x800 (the hero keeps only "How it works", the record strip is one
// line), and a bout stop reads title, then the two of you on one short row, then one leading choice: the lead fills the
// first row with its pay chip, Auto-battle and Auto-continue share the second; the pay notes fold under "Pay & rules".
// Measured in the browser for the PR (360x800: chosen card bottom 620 <= bar top 639; run view 2.54 -> 2.26 screens).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const css = read("app/ladder/ladder.css");
const blockAfter = (marker) => { const at = css.indexOf(marker); assert.ok(at >= 0, marker); return css.slice(at, css.indexOf("\n}\n", at)); };

test("a bout stop names who you face before the two of you, then the choice", () => {
  const panel = read("app/ladder/ladder-stop-panel.tsx");
  const body = panel.slice(panel.indexOf("function BoutPanel"));
  const heading = body.indexOf("<h2 ref={boutHeading}");
  assert.ok(heading > 0 && heading < body.indexOf("<FieldVersus run={run} setup={setup} />"), "the title sits above the VS row");
  assert.ok(body.indexOf("<FieldVersus run={run} setup={setup} />") < body.indexOf("{compact && actions}"), "then the choice");
});

test("on a phone the pay preview and the pay notes fold under one Pay & rules line; the HP is said once", () => {
  const panel = read("app/ladder/ladder-stop-panel.tsx");
  assert.match(panel, /<details className="field-notes-fold"><summary>Pay &amp; rules<\/summary>\{!onResume && payEstimate && <LadderObjectivePreview preview=\{payEstimate\} showMeter \/>\}\{notes\}<\/details>/);
  assert.match(panel, /\{!onResume && payEstimate && !compact && <LadderObjectivePreview preview=\{payEstimate\} showMeter=\{false\} \/>\}/, "wide screens keep it in place");
  assert.match(panel, /\{stillHurt && !compact && <p>\{opponentHpWords\(them\)\}\.<\/p>\}/, "the VS row already shows a hurt opponent's HP on a phone");
});

test("the portrait bout bar leads with one choice; phone landscape keeps its one row of three", () => {
  const bar = blockAfter("@media (max-width: 860px) and (min-height: 501px) {");
  assert.match(bar, /\.field-bout-controls > :first-child \{ grid-column: 1 \/ -1; \}/, "the lead takes the first row");
  assert.match(bar, /\.field-bout-controls > \.field-bout-choice:first-child \{ grid-template-columns: minmax\(0, 1fr\) auto;/, "its pay chip beside it");
  assert.match(bar, /\.field-chain-start \{ grid-column: auto;/, "Auto-continue shares the second row with Auto-battle");
  assert.match(bar, /min-height: 50px/, "the lead is the bigger target; the rest stay 44px");
  const tall = blockAfter("@media (max-width: 860px) and (min-height: 661px) {");
  assert.match(tall, /\.field-versus img \{ width: 48px; height: 48px; \}/, "the two of you on one short row, on a tall phone");
  assert.doesNotMatch(bar, /field-versus/, "a short phone (660px or less) keeps its own compact row beside the name");
  assert.doesNotMatch(bar.replace(/\/\*[\s\S]*?\*\//g, ""), /#[0-9a-f]{3,6}\b|rgb\(|green/i, "tokens only");
  assert.match(css, /\.field-page \.field-bout-controls \{ grid-template-columns: repeat\(3, minmax\(0, 1fr\)\); \}/, "landscape is untouched");
});

test("the pre-run pick on a tall portrait phone: How it works stays, the intro opens under it, the record strip is one line", () => {
  const pick = blockAfter("@media (max-width: 440px) and (min-height: 661px) and (orientation: portrait) {");
  assert.match(pick, /\.page-hero-intro:not\(\.is-open\) \{ display: none; \}/, "the toggle still opens the intro");
  assert.doesNotMatch(pick, /page-hero-more/, "How it works is never hidden");
  assert.match(pick, /\.field-page \.field-record-strip \{ padding: 6px 10px; font-size: 12px; \}/);
  assert.doesNotMatch(pick, /nowrap/, "a long figure may still wrap rather than spill");
});
