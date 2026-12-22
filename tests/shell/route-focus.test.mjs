// A page change (A11Y-D25): focus that dropped with the old page goes to the new page's heading, else one polite live
// region says the screen's name; never both, never twice (app/shell/route-focus.ts).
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
    const node = { tagName: "H1", tabIndex: 0, isConnected: true, hasAttribute: (name) => name in attributes, focus() { doc.activeElement = node; } };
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

test("one route story: focus that dropped lands on the heading; focus that survived hears the name; never both", () => {
  const { doc, stage, said, region } = setup();
  arriveOnPage(stage, "home", false, "Home");
  assert.equal(said(), "", "the first page: the live region is made and says nothing");
  assert.equal(region().attributes["aria-live"], "polite");
  assert.ok("data-stay-live" in region().attributes, "the tour never makes it inert");
  const tab = { isConnected: true };
  doc.activeElement = tab;
  arriveOnPage(stage, "collection", true, "Collection");
  assert.equal(doc.activeElement, tab, "a tab in the bar keeps its focus");
  assert.equal(said(), "Collection", "and the screen's name is said, not the heading's text");
  region().textContent = "";
  arriveOnPage(stage, "collection", false, "Collection");
  assert.equal(said(), "", "the same page committed again (a browser event twice, the route mover) says nothing");
  doc.activeElement = doc.body;
  arriveOnPage(stage, "cards", false, "Card Library");
  assert.equal(doc.activeElement, stage.h1, "a link or Back that dropped focus: the heading takes it");
  assert.equal(said(), "", "which a screen reader reads: no second announcement");
});

test("a lazy page's wait survives the same page committed again", () => {
  const { doc, stage, makeHeading, mutate } = setup({ heading: false });
  arriveOnPage(stage, "home", false, "Home");
  doc.activeElement = doc.body;
  arriveOnPage(stage, "jobs", false, "Job Board");
  arriveOnPage(stage, "jobs", false, "Job Board"); // popstate and hashchange, or the route mover's second commit
  stage.h1 = makeHeading();
  mutate();
  assert.equal(doc.activeElement, stage.h1, "the heading that arrived still takes focus");
});

test("a page left before its name was said is never named after it (Codex P2 on #434)", () => {
  const { doc, stage, said } = setup();
  const timers = new Map();
  let next = 1;
  globalThis.window = { setTimeout: (run) => { timers.set(next, run); return next++; }, clearTimeout: (id) => timers.delete(id) };
  arriveOnPage(stage, "settings", false, "Settings");
  doc.activeElement = { isConnected: true };
  arriveOnPage(stage, "collection", true, "Collection"); // a tab kept focus: "Collection" is queued
  doc.activeElement = doc.body;
  arriveOnPage(stage, "cards", true, "Card Library"); // within 100ms: focus lands on the heading
  for (const run of timers.values()) run();
  assert.equal(doc.activeElement, stage.h1);
  assert.equal(said(), "", "Collection is not said over the Card Library");
  doc.activeElement = { isConnected: true };
  arriveOnPage(stage, "collection", false, "Collection"); // Back with focus kept: "Collection" is queued
  arriveOnPage(stage, "collection", false, "Collection"); // the same page committed again
  for (const run of timers.values()) run();
  assert.equal(said(), "Collection", "the same page again keeps its pending name");
});

test("the shell runs it after every route change", () => {
  const source = readFileSync(new URL("../../app/shell/companion-app.tsx", import.meta.url), "utf8");
  assert.match(source, /const goRoute = \(next: SiteRoute\) => \{\n\s*movedByPage\.current = true;/);
  assert.match(source, /return arriveOnPage\(stageRef\.current, samePage\(route\.page\), byPage, screenTitle\(route\)\);/);
  assert.match(source, /<div key=\{routeKey\} ref=\{stageRef\} className="view-stage">/);
});
