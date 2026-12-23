// The browser checks' waits (scripts/check/check-waits.mjs) end on their own: a page that never settles costs a
// bounded wait and a named failure, never a hung CI job. A fake page runs each wait's in-page code against a stub
// document, so the real code is what is timed.
import assert from "node:assert/strict";
import test from "node:test";
import { matAtRest, routeDrawn } from "../../scripts/check/check-waits.mjs";

/** A page whose `evaluate` runs the function here, against `document` and `location` stubs. */
function fakePage({ document, location }) {
  return {
    waitForTimeout: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    evaluate: async (run, argument) => {
      Object.assign(globalThis, { document, location });
      try { return await run(argument); } finally { delete globalThis.document; delete globalThis.location; }
    },
  };
}

const still = { getBoundingClientRect: () => ({ x: 10, y: 20, width: 80 }) };

test("matAtRest returns within its limit when a finite animation is paused and never finishes", async () => {
  const paused = { effect: { getTiming: () => ({ iterations: 1 }) }, finished: new Promise(() => {}) };
  const document = { querySelector: () => ({ getAnimations: () => [paused] }), querySelectorAll: () => [still] };
  const started = Date.now();
  assert.equal(await matAtRest(fakePage({ document })), true);
  assert.ok(Date.now() - started < 8_000, `waited ${Date.now() - started} ms`);
});

test("routeDrawn waits for the address's own page, not the page still drawn from the last address", async () => {
  const drawn = { dataset: { appRoute: "manual" } };
  const page = fakePage({ document: { documentElement: drawn }, location: { hash: "#settings" } });
  setTimeout(() => { drawn.dataset.appRoute = "settings"; }, 300);
  const started = Date.now();
  assert.equal(await routeDrawn(page), true);
  assert.ok(Date.now() - started >= 250, "answered before the new page drew");
});
