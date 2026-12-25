// Keyboard focus on the mat around its overlays: the scene reveal hands focus back to something real when it goes,
// and a decision sheet keeps Tab inside itself even when focus starts behind it.
import "../helpers/tsx-hooks.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { tableMatSource } from "../helpers/mat-source.mjs";

const { sceneFocusTarget } = await import("../../app/story/scene-reveal.tsx");
const { sheetTabTarget } = await import("../../app/mat/sheet-tab-trap.ts");

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const node = (name, { inside = null, connected = true } = {}) => ({ name, isConnected: connected, inside });
/** A page whose only lookup is the open decision sheets' buttons; `contains` follows each node's `inside`. */
const page = (decisionButtons = []) => ({ body: node("BODY"), querySelectorAll: () => decisionButtons });
const overlay = (name) => { const element = node(name); element.contains = (other) => other?.inside === element; return element; };

test("after the scene reveal, focus goes to the Scene slot when the reveal opened over <body>", () => {
  const doc = page();
  const landing = node("Location: Rooftop");
  assert.equal(sceneFocusTarget({ opener: doc.body, overlay: overlay("reveal"), landing }, doc), landing);
  assert.equal(sceneFocusTarget({ opener: null, overlay: overlay("reveal"), landing }, doc), landing);
});

test("after the scene reveal, focus goes back to the control that had it, never to a part of the reveal", () => {
  const doc = page();
  const reveal = overlay("reveal");
  const landing = node("Scene");
  const opener = node("End turn");
  assert.equal(sceneFocusTarget({ opener, overlay: reveal, landing }, doc), opener);
  const insideReveal = node("Got it. Back to the mat", { inside: reveal, connected: false });
  assert.equal(sceneFocusTarget({ opener: insideReveal, overlay: reveal, landing }, doc), landing, "a detached part of the reveal is never the target");
  assert.equal(sceneFocusTarget({ opener: node("Gone", { connected: false }), overlay: reveal, landing }, doc), landing);
});

test("a decision that opened under the reveal takes focus when the reveal goes", () => {
  const reveal = overlay("reveal");
  const revealsOwnButton = node("Got it", { inside: reveal });
  const decision = node("Discard 1 Junk: draw 1");
  const doc = page([revealsOwnButton, decision]);
  assert.equal(sceneFocusTarget({ opener: node("End turn"), overlay: reveal, landing: node("Scene") }, doc), decision);
});

test("the reveal remembers its opener while it renders, before its top layer takes focus", () => {
  const source = read("app/story/scene-reveal.tsx");
  assert.doesNotMatch(source, /useEffect\(\(\) => \{\s*restoreRef\.current = document\.activeElement/, "an effect runs after the top layer has moved focus inside");
  assert.match(source, /sceneFocusTarget\(/);
});

const sheet = (buttons) => ({ contains: (element) => buttons.includes(element), buttons });

test("Tab from anywhere behind a decision sheet lands on the sheet", () => {
  const buttons = [node("Discard 1 Junk: draw 1"), node("Not now")];
  const behind = node("Auto battle");
  assert.equal(sheetTabTarget(sheet(buttons), buttons, behind, false), buttons[0]);
  assert.equal(sheetTabTarget(sheet(buttons), buttons, behind, true), buttons[1]);
  assert.equal(sheetTabTarget(sheet(buttons), buttons, null, false), buttons[0]);
});

test("Tab wraps at the sheet's edges and moves normally inside it", () => {
  const buttons = [node("A"), node("B"), node("C")];
  assert.equal(sheetTabTarget(sheet(buttons), buttons, buttons[2], false), buttons[0]);
  assert.equal(sheetTabTarget(sheet(buttons), buttons, buttons[0], true), buttons[2]);
  assert.equal(sheetTabTarget(sheet(buttons), buttons, buttons[1], false), null);
  assert.equal(sheetTabTarget(sheet(buttons), [], buttons[1], false), null);
});

test("a dialog or tour note open above the sheet keeps its own Tab order", () => {
  const buttons = [node("A"), node("B")];
  const fightLog = { contains: () => false };
  const inLog = { ...node("Close the fight log"), closest: (selector) => (selector.includes("dialog[open]") ? fightLog : null) };
  assert.equal(sheetTabTarget(sheet(buttons), buttons, inLog, false), null);
});

test("both mat decision sheets trap Tab: the engine's choices and the equip choice", () => {
  const source = tableMatSource();
  assert.match(source, /useSheetTabTrap\(sheetRef/);
  assert.match(source, /export function EquipChoiceSheet[^]*?useSheetTabTrap\(sheet\);/);
  assert.match(source, /ref=\{sheet\} className="qd-choice__sheet tone-action" role="dialog" aria-modal="true"/);
});

test("a sheet that holds focus itself (tabindex -1) counts as outside: Tab and Shift+Tab both stay in it", () => {
  const buttons = [node("A"), node("B")];
  const box = sheet(buttons);
  assert.equal(sheetTabTarget(box, buttons, box, false), buttons[0]);
  assert.equal(sheetTabTarget(box, buttons, box, true), buttons[1], "Shift+Tab from the sheet does not leave it");
});

test("the Upgrade desk traps Tab like the other mat sheets, over every Tab stop (its summary too)", () => {
  assert.match(read("app/mat/mat-ascend-desk.tsx"), /useSheetTabTrap\(dialogRef\);/);
  const trap = read("app/mat/sheet-tab-trap.ts");
  assert.match(trap, /focusableIn\(sheet\)/, "the shared list of Tab stops, not buttons alone");
  assert.doesNotMatch(trap, /querySelectorAll<HTMLButtonElement>\("button:not\(:disabled\)"\)/);
});
