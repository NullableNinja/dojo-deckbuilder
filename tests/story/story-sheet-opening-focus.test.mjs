// Where a Story sheet puts focus when it opens (app/story/story-sheet.tsx), mounted with react-dom on the repo's small
// fake DOM: an event on Auto-continue focuses Auto's pick wherever it sits in the list, not the first option; with no
// pick marked, the first option takes focus.
import test from "node:test";
import assert from "node:assert/strict";
import "../helpers/tsx-hooks.mjs";
import { installFakeDom } from "../helpers/fake-dom.mjs";
import { createRequire } from "node:module";

installFakeDom();
// The test loader swaps React's hooks for still ones; this mount runs its effects, so it hands the real hooks back.
globalThis.__hookRuntime = createRequire(import.meta.url)("react");
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const React = await import("react");
const { createRoot } = await import("react-dom/client");
const { ChoiceSheet } = await import("../../app/story/story-sheet.tsx");

const EVENT = {
  kind: "choice",
  pending: { kind: "choice", source: "event", title: "The Drying Fee", text: "One tea towel." },
  options: ["Pay it", "Fold the towel into a sling", "Walk away"].map((label, index) => ({ index, unavailable: null, option: { label } })),
};

function focusedLabel(recommended) {
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  React.act(() => root.render(React.createElement(ChoiceSheet, { decision: EVENT, env: { pkg: {} }, onChoose: () => {}, recommended })));
  assert.equal(document.activeElement.tagName, "BUTTON", "focus is on an option");
  const label = document.activeElement.querySelector("b")?.textContent ?? null;
  const marked = document.activeElement.querySelector(".saga-option-auto")?.textContent ?? null;
  React.act(() => root.unmount());
  host.parentNode.removeChild(host);
  return { label, marked };
}

test("an event on Auto-continue opens with Auto's pick focused, even when it is not the first option", () => {
  assert.deepEqual(focusedLabel(2), { label: "Walk away", marked: "Auto's pick" });
  assert.deepEqual(focusedLabel(1), { label: "Fold the towel into a sling", marked: "Auto's pick" });
});

test("with no pick marked, the first option takes focus", () => {
  assert.deepEqual(focusedLabel(null), { label: "Pay it", marked: null });
});
