// In-page navigation (a "Start a run" button, a Desk search result, a See also chip) removes the control that was
// pressed, so focus fell to <body> and the next Tab skipped the whole new page. The new page's heading takes focus.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { arriveOnPage, focusNewPage } from "../../app/shell/route-focus.ts";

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
  // The live region: made on first use, found again after.
  let region = null;
  doc.querySelector = (selector) => (selector === "[data-route-announcer]" ? region : null);
  doc.createElement = () => ({ attributes: {}, setAttribute(name, value) { this.attributes[name] = value; }, textContent: "" });
  body.append = (node) => { region = node; };
  const observers = [];
  globalThis.document = doc;
  globalThis.MutationObserver = class { constructor(run) { this.run = run; this.on = false; observers.push(this); } observe() { this.on = true; } disconnect() { this.on = false; } };
  const mutate = () => observers.filter((observer) => observer.on).forEach((observer) => observer.run());
  globalThis.window = { setTimeout: (run) => run(), clearTimeout: () => undefined };
  return { doc, body, stage, makeHeading, mutate, observers, said: () => region?.textContent ?? null, region: () => region };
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

test("a new page whose heading did not take focus is named once, in one polite live region (A11Y-D25)", () => {
  const { doc, stage, said, region } = setup();
  stage.h1.textContent = "Collection";
  arriveOnPage(stage, "home", false);
  assert.equal(said(), "", "the first page: the live region is made, and says nothing");
  assert.equal(region().attributes["aria-live"], "polite");
  const tab = { isConnected: true };
  doc.activeElement = tab;
  arriveOnPage(stage, "collection", true);
  assert.equal(doc.activeElement, tab, "a tab in the bar keeps its focus");
  assert.equal(said(), "Collection", "and the new page is named");
  region().textContent = "";
  arriveOnPage(stage, "collection", true);
  assert.equal(said(), "", "a change within the page (a card, a tab) is not named again");
  doc.activeElement = doc.body;
  stage.h1.textContent = "Card Library";
  arriveOnPage(stage, "cards", true);
  assert.equal(doc.activeElement, stage.h1, "focus that went with the old page goes to the heading");
  assert.equal(said(), "", "which a screen reader reads: no second announcement");
  arriveOnPage(stage, "home", false);
  assert.equal(said(), "Card Library", "Back moves no focus, so the page is named (the heading text here is the fake's)");
});

test("a page left before its name was said is never named after it (Codex P2 on #434)", () => {
  const { doc, stage, said } = setup();
  const timers = new Map();
  let next = 1;
  globalThis.window = { setTimeout: (run) => { timers.set(next, run); return next++; }, clearTimeout: (id) => timers.delete(id) };
  stage.h1.textContent = "Collection";
  arriveOnPage(stage, "settings", false);
  doc.activeElement = { isConnected: true };
  arriveOnPage(stage, "collection", true); // a tab kept focus: "Collection" is queued
  doc.activeElement = doc.body;
  stage.h1.textContent = "Card Library";
  arriveOnPage(stage, "cards", true); // within 100ms: focus lands on the heading
  for (const run of timers.values()) run();
  assert.equal(doc.activeElement, stage.h1);
  assert.equal(said(), "", "Collection is not said over the Card Library");
  doc.activeElement = { isConnected: true };
  stage.h1.textContent = "Collection";
  arriveOnPage(stage, "collection", false); // Back: "Collection" is queued
  arriveOnPage(stage, "collection", false); // the same page committed again
  for (const run of timers.values()) run();
  assert.equal(said(), "Collection", "the same page again keeps its pending name");
});

test("the shell runs it after every route change", () => {
  const source = readFileSync(new URL("../../app/shell/companion-app.tsx", import.meta.url), "utf8");
  assert.match(source, /const goRoute = \(next: SiteRoute\) => \{\n\s*movedByPage\.current = true;/);
  assert.match(source, /return arriveOnPage\(stageRef\.current, samePage\(route\.page\), byPage\);/);
  assert.match(source, /<div key=\{routeKey\} ref=\{stageRef\} className="view-stage">/);
});
