// In-page navigation (a "Start a run" button, a Desk search result, a See also chip) removes the control that was
// pressed, so focus fell to <body> and the next Tab skipped the whole new page. The new page's heading takes focus.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { focusNewPage } from "../../app/shell/route-focus.ts";

/** A page stage whose heading may arrive later (a lazy page), and a MutationObserver the test triggers by hand. */
function setup({ heading = true } = {}) {
  const body = { isConnected: true };
  const doc = { body, activeElement: body };
  const makeHeading = () => {
    const attributes = {};
    const node = { tabIndex: 0, isConnected: true, hasAttribute: (name) => name in attributes, focus() { doc.activeElement = node; } };
    Object.defineProperty(node, "tabIndex", { get: () => Number(attributes.tabindex ?? 0), set: (value) => { attributes.tabindex = String(value); } });
    return node;
  };
  const stage = { h1: heading ? makeHeading() : null, querySelector: (selector) => (selector === "h1" ? stage.h1 : null) };
  const observers = [];
  globalThis.document = doc;
  globalThis.MutationObserver = class { constructor(run) { this.run = run; this.on = false; observers.push(this); } observe() { this.on = true; } disconnect() { this.on = false; } };
  const mutate = () => observers.filter((observer) => observer.on).forEach((observer) => observer.run());
  return { doc, body, stage, makeHeading, mutate, observers };
}

test("focus lost with the old page goes to the new page's heading", () => {
  const { doc, stage } = setup();
  focusNewPage(stage);
  assert.equal(doc.activeElement, stage.h1);
  assert.equal(stage.h1.tabIndex, -1, "the heading takes focus without joining the Tab order");
});

test("a lazy page's heading takes focus as soon as it arrives", () => {
  const { doc, body, stage, makeHeading, mutate, observers } = setup({ heading: false });
  focusNewPage(stage);
  assert.equal(doc.activeElement, body);
  stage.h1 = makeHeading();
  mutate();
  assert.equal(doc.activeElement, stage.h1);
  assert.equal(observers.every((observer) => !observer.on), true, "and it stops watching");
});

test("focus that survived the move (a tab in the bar) or that the page placed itself is left alone", () => {
  const { doc, stage } = setup();
  const tab = { isConnected: true };
  doc.activeElement = tab;
  focusNewPage(stage);
  assert.equal(doc.activeElement, tab);
});

test("the shell runs it after every in-page move", () => {
  const source = readFileSync(new URL("../../app/shell/companion-app.tsx", import.meta.url), "utf8");
  assert.match(source, /const goRoute = \(next: SiteRoute\) => \{\n\s*movedByPage\.current = true;/);
  assert.match(source, /focusNewPage\(stageRef\.current\)/);
  assert.match(source, /<div key=\{routeKey\} ref=\{stageRef\} className="view-stage">/);
});
