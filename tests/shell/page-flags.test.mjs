// Page flags (app/shell/page-flags.ts): page-wide CSS reads data-shows-* attributes that the shell sets, never :has()
// on html, :root, body or .site-frame, which made every DOM change re-check the shell's styles. The shell marks and
// unmarks the holders as pieces come and go, and every flag the CSS reads is one the shell sets.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { flagAttribute, markPageFlags, PAGE_FLAGS, shownFlags } from "../../app/shell/page-flags.ts";

const root = new URL("../../", import.meta.url).pathname;
function cssFiles(dir) {
  return readdirSync(join(root, dir), { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return cssFiles(path);
    return entry.name.endsWith(".css") ? [path] : [];
  });
}
// A :has() whose subject is the page itself, after any attribute or other pseudo-class on it.
const pageHas = /(?:^|[\s,{(>+~])(?:html|:root|body|\.site-frame)(?:\[[^\]]*\]|:(?!has\()[\w-]+(?:\([^)]*\))?)*:has\(/m;
const sheets = cssFiles("app").map((path) => ({ path, css: readFileSync(join(root, path), "utf8") }));

test("no page-level :has(): html, :root, body and .site-frame read page flags instead", () => {
  const offenders = sheets.filter(({ css }) => pageHas.test(css)).map(({ path }) => path);
  assert.deepEqual(offenders, [], "use a data-shows-* page flag (app/shell/page-flags.ts)");
});

test("the ban sees every spelling of a page-level :has()", () => {
  for (const css of ["body:has(.a) { x: y }", ":root[data-theme=\"dark\"] .site-frame:has(.a .b) {}", "html:not(.x):has(> .a) {}", ".x, :root:has(.a) {}"]) assert.match(css, pageHas, css);
  for (const css of [".page-tabs-bar:has(> .pager) {}", ".site-frame-note:has(.a) {}", ".nobody:has(.a) {}"]) assert.doesNotMatch(css, pageHas, css);
});

test("every flag the CSS reads is one the shell sets, and every flag the shell sets is read", () => {
  const read = new Set(sheets.flatMap(({ css }) => [...css.matchAll(/\[data-shows-([a-z-]+)\]/g)].map((match) => match[1])));
  assert.deepEqual([...read].filter((name) => !(name in PAGE_FLAGS)), [], "a flag no one sets");
  assert.deepEqual(Object.keys(PAGE_FLAGS).filter((name) => !read.has(name)), [], "a flag no one reads");
});

// A stand-in document: each piece matches the selectors listed for it; holders keep their attributes in a Set.
function fakeDocument() {
  const holder = () => { const names = new Set(); return { names, toggleAttribute: (name, on) => (on ? names.add(name) : names.delete(name)), removeAttribute: (name) => names.delete(name) }; };
  const html = holder(), body = holder(), frame = holder();
  const pieces = [];
  return {
    html, body, frame, pieces,
    documentElement: html, body,
    querySelector: (selector) => (selector === ".site-frame" ? frame : null),
    querySelectorAll: () => pieces,
  };
}
const piece = (...selectors) => ({ matches: (selector) => selectors.includes(selector) });
function fakeObserver() {
  const observers = [];
  class Observer { constructor(callback) { this.callback = callback; this.live = false; observers.push(this); } observe() { this.live = true; } disconnect() { this.live = false; } }
  return { Observer, changed: () => observers.filter((observer) => observer.live).forEach((observer) => observer.callback([])), observers };
}

test("a flag is shown while a piece matches its selector", () => {
  const doc = fakeDocument();
  doc.pieces.push(piece(PAGE_FLAGS["live-mat"]), piece(PAGE_FLAGS["desk"], PAGE_FLAGS["pinned-cta"]));
  assert.deepEqual([...shownFlags(doc)].sort(), ["desk", "live-mat", "pinned-cta"]);
});

test("the shell marks html, body and .site-frame, follows changes and clears every flag on unmount", () => {
  const doc = fakeDocument(), watch = fakeObserver();
  doc.pieces.push(piece(PAGE_FLAGS["live-mat"]));
  const unmount = markPageFlags(doc, PAGE_FLAGS, watch.Observer);
  for (const holder of [doc.html, doc.body, doc.frame]) assert.deepEqual([...holder.names], [flagAttribute("live-mat")]);

  doc.pieces.splice(0, 1, piece(PAGE_FLAGS["forge-builder"]));
  watch.changed();
  for (const holder of [doc.html, doc.body, doc.frame]) assert.deepEqual([...holder.names], [flagAttribute("forge-builder")], "the mat left, the builder came");

  unmount();
  for (const holder of [doc.html, doc.body, doc.frame]) assert.equal(holder.names.size, 0, "nothing left behind");
  assert.ok(watch.observers.every((observer) => !observer.live), "the observer stops");
});

test("the shell mounts the flags once, inside the site frame", () => {
  const app = readFileSync(join(root, "app/shell/companion-app.tsx"), "utf8");
  assert.match(app, /className=\{`site-frame\$\{shellMatch \? " site-frame--match" : ""\}`\}><StillBehindOverlay \/><PageFlags \/>/);
  assert.equal(app.match(/<PageFlags \/>/g).length, 1);
});
