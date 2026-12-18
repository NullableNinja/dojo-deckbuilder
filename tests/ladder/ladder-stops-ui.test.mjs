// The Corporate Ladder's richer-stop and half-floor components (app/ladder/ladder-stops-ui.tsx), rendered to static markup:
// roles, labels and the words a player must see (the Notice's one line, the grudge stakes, "2 stops", prices), and
// the source rules the contract sets (plain props: nothing from app/ladder/ladder-run.ts; tokens, not colours; no green).
import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const source = readFileSync(join(root, "app/ladder/ladder-stops-ui.tsx"), "utf8");
const css = readFileSync(join(root, "app/ladder/ladder-stops.css"), "utf8");

/** The component file as plain JS: JSX compiled, its stylesheet dropped, the dialog hook stubbed (effects never run on the server). */
async function loadComponents() {
  const { outputText } = ts.transpileModule(source, { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } });
  const js = outputText
    .replace(/^import\s+["']\.\/ladder-stops\.css["'];?$/m, "")
    .replace(/from\s+["']\.\.\/ui\/modal-dialog["']/, `from "data:text/javascript,export const useModalDialog = () => {};"`);
  const dir = join(root, "node_modules/.cache/ladder-stops-ui-test");
  mkdirSync(dir, { recursive: true });
  const file = join(dir, "ladder-stops-ui.mjs");
  writeFileSync(file, js);
  return import(pathToFileURL(file).href);
}
const ui = await loadComponents();
const html = (component, props) => renderToStaticMarkup(h(component, props));
const noop = () => {};

const LANES = [
  { id: "a", name: "The Back Stairs", stamp: "fight", prize: "Equipment and 2 Petty Cash", stops: [{ label: "Grudge match", chip: "Off the clock", kind: "rival", text: "A rematch." }, { label: "Errand", chip: "Pays off at the door", kind: "errand" }] },
  { id: "b", name: "The Long Corridor", stamp: "quiet", prize: "A card from your printing's Market", stops: [{ label: "Office Pool", kind: "wager" }, { label: "Lucky find", kind: "boon" }] },
];

test("the Building Notice is a labelled slip with its one plain line, full and compact", () => {
  const line = "Today: Casual Friday - every fighter starts with +1 Focus.";
  const full = html(ui.NoticeSlip, { title: "Casual Friday", line });
  assert.match(full, /<aside class="lstop-notice" aria-label="Building Notice: Casual Friday">/);
  assert.ok(full.includes(line));
  assert.match(full, /Building Notice/);
  const compact = html(ui.NoticeSlip, { title: "Casual Friday", line, compact: true });
  assert.match(compact, /lstop-notice--compact/);
  assert.ok(compact.includes(line), "the compact slip still carries the whole line");
});

test("route cards list both routes with stamp, 2 stops, every stop's chip, prize, Choose and Details", () => {
  const out = html(ui.RouteCards, { lanes: LANES, onChoose: noop });
  assert.match(out, /<ol class="lstop-routes__list" aria-label="Choose a route">/);
  assert.equal(out.match(/class="lstop-route is-/g).length, 2);
  assert.match(out, />Fight</);
  assert.match(out, />Quiet</);
  assert.equal(out.match(/>2 stops</g).length, 2);
  for (const chip of ["Off the clock", "Pays off at the door"]) assert.ok(out.includes(`<span class="lstop-chip">${chip}</span>`));
  assert.ok(out.includes("Equipment and 2 Petty Cash"));
  assert.match(out, />Take The Back Stairs</);
  assert.match(out, /aria-haspopup="dialog"[^>]*>See stops<span class="sr-only"> on The Long Corridor/);
  assert.match(out, /<dialog class="lstop-sheet lstop-sheet--route" aria-labelledby=/, "the Details sheet is a labelled dialog");
});

test("a chosen route is marked and the other is dimmed, with no Choose left", () => {
  const out = html(ui.RouteCards, { lanes: LANES, onChoose: noop, chosen: "b" });
  assert.match(out, /lstop-route is-quiet is-chosen/);
  assert.match(out, /lstop-route is-fight is-passed/);
  assert.match(out, /\(your route\)/);
  assert.match(out, /\(not taken\)/);
  assert.doesNotMatch(out, />Take The /);
});

test("the route details sheet describes every stop", () => {
  const out = html(ui.RouteDetailsSheet, { lane: LANES[0], open: true, onClose: noop, onChoose: noop });
  assert.match(out, /Stop 1: Grudge match/);
  assert.match(out, /Stop 2: Errand/);
  assert.match(out, /A rematch\./);
  assert.match(out, /aria-label="Close the route details"/);
  assert.match(out, />Take The Back Stairs</);
});

test("the merchant prices in Petty Cash, disables what you cannot afford or is sold, and can be left", () => {
  const out = html(ui.MerchantPanel, { name: "The Petty Cash Window", keeper: "Accounts Payable", text: "Cash only.", cash: 5, onBuy: noop, onLeave: noop, offers: [
    { label: "Requisition form", text: "A card.", price: 3, affordable: true },
    { label: "Locker key", text: "Equipment.", price: 7, affordable: false },
    { label: "First-aid kit", text: "Heal 10.", price: 2, affordable: true, sold: true },
  ] });
  assert.match(out, /<section class="lstop-shop" aria-labelledby=/);
  assert.match(out, /<span class="lstop-cash"><span class="sr-only">5 Petty Cash<\/span>/);
  assert.match(out, /Buy · 3 Petty Cash/);
  assert.equal(out.match(/<button type="button" class="lstop-offer[^"]*" disabled="">/g).length, 2);
  assert.match(out, /Need 2 more Petty Cash/);
  assert.match(out, />Sold this run</);
  assert.match(out, />Leave merchant</);
});

test("the grudge sheet offers the reel first, hand play and always the stakes, never a skip", () => {
  const props = { open: true, title: "The Grudge", text: "Brenda waits.", opponentName: "Brenda", onWatch: noop, onFight: noop, onClose: noop };
  const out = html(ui.GrudgeSheet, props);
  assert.match(out, /<dialog class="lstop-sheet lstop-sheet--grudge" aria-labelledby=/);
  assert.ok(out.indexOf("Watch the reel") < out.indexOf("Fight it yourself"), "Watch the reel comes first");
  assert.ok(out.includes("No Merit. Off the clock. A loss costs HP, not the run."));
  assert.equal(ui.GRUDGE_STAKES, "No Merit. Off the clock. A loss costs HP, not the run.");
  assert.doesNotMatch(out, /Skip/);
  assert.doesNotMatch(html(ui.GrudgeSheet, { ...props, onSkip: noop }), /Skip/, "grudge matches are unskippable (owner, Dec 17)");
});

test("the Ladder's bout panel offers no Skip grudge button", async () => {
  const { readFile } = await import("node:fs/promises");
  const source = await readFile(new URL("../../app/ladder/ladder-stop-panel.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(source, /Skip grudge/);
});

test("the grudge result says how it went and that the run goes on", () => {
  const lost = html(ui.GrudgeResult, { won: false, text: "You limp on at 9 HP.", onContinue: noop });
  assert.match(lost, /lstop-result is-lost/);
  assert.match(lost, /<h2 id="[^"]+" tabindex="-1">Lost the grudge match<\/h2>/);
  assert.match(lost, /The run goes on/);
  assert.match(html(ui.GrudgeResult, { won: true, text: "Settled.", onContinue: noop }), /Grudge settled/);
});

test("the choice panel is a labelled section of buttons, and a disabled choice is disabled", () => {
  const out = html(ui.ChoicePanel, { eyebrow: "Infirmary", title: "The nurse looks you over", text: "Pick one.", onChoose: noop, choices: [
    { label: "Rest", summary: "Heal 12 HP." }, { label: "Stretch", summary: "+1 Max HP, heal 6." }, { label: "Tidy", summary: "Shred a starter card, heal 4.", disabled: true },
  ] });
  assert.match(out, /<section class="lstop-choice" aria-labelledby=/);
  assert.equal(out.match(/<button type="button" class="lstop-choice__option"/g).length, 3);
  assert.equal(out.match(/disabled=""/g).length, 1);
  assert.match(out, /<b>Stretch<\/b><span>\+1 Max HP, heal 6\.<\/span>/);
});

test("twist and Case chips name their kind; the cash chip reads as Petty Cash", () => {
  assert.match(html(ui.TwistChip, { kind: "twist", name: "The Union Rep", text: "+6 HP." }), /lstop-twist is-twist.*>Twist<.*The Union Rep/);
  assert.match(html(ui.TwistChip, { kind: "case", name: "The Missing Stapler", text: "+1 Focus." }), /lstop-twist is-case.*>Case</);
  // Read as text: an aria-label on a plain span is ignored, and every visible part is hidden, so it said nothing (A11Y-D20).
  const chip = html(ui.CashChip, { amount: 0 });
  assert.match(chip, /<span class="sr-only">0 Petty Cash<\/span>/);
  assert.doesNotMatch(chip, /aria-label/);
  assert.equal(ui.cashWords(4), "4 Petty Cash");
});

test("the half step and the half-floor path mark where you are and which route was taken", () => {
  const step = html(ui.HalfStep, { number: "1½", name: "The Loading Dock Stairwell", state: "here" });
  assert.match(step, /<li class="ladder-rung ladder-rung--half is-here" aria-current="step">/);
  assert.match(step, />1½</);
  const path = html(ui.HalfFloorPath, { number: "1½", name: "The Loading Dock Stairwell", chosen: "a",
    head: [{ kind: "landing", label: "Landing", state: "done" }],
    lanes: [{ id: "a", name: "The Back Stairs", stamp: "fight", stops: [{ kind: "rival", label: "Grudge match", state: "here" }] }, { id: "b", name: "The Long Corridor", stamp: "quiet", stops: [{ kind: "wager", label: "Office Pool", state: "ahead" }] }],
    tail: [{ kind: "door", label: "Door", state: "ahead" }] });
  assert.match(path, /aria-label="Floor 1½: The Loading Dock Stairwell"/);
  assert.match(path, /role="group" aria-label="The fork"/);
  assert.match(path, /lstop-path__lane is-fight is-chosen/);
  assert.match(path, /lstop-path__lane is-quiet is-passed/);
  assert.equal(path.match(/aria-current="step"/g).length, 1);
});

test("the components stay presentational and on the Paper-Fu tokens", () => {
  assert.doesNotMatch(source, /from\s+["']\.\/field-test/, "no imports from app/ladder/ladder-run.ts");
  assert.doesNotMatch(source, /from\s+["']\.\/ladder-orders/, "no imports from app/ladder/ladder-orders.ts");
  const colours = css.replace(/\/\*[\s\S]*?\*\//g, "").match(/#[0-9a-f]{3,8}\b|rgba?\(/gi) ?? [];
  assert.deepEqual(colours, [], "no hard-coded colours: tokens only");
  assert.doesNotMatch(css, /--pf-guard|--pf-health-high|\bgreen\b/, "green is not a ladder colour");
  assert.match(css, /prefers-reduced-motion: no-preference/);
  assert.match(css, /:root:not\(\[data-motion="reduced"\]\)/);
});
