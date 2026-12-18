// Offline after a first visit (bug hunt, Dec 2026). On a first visit the page loads Home and its shared modules
// before the service worker controls it, so those requests never pass through the worker and are never kept. Pages
// opened later reuse those modules from memory, so nothing ever kept them: an offline reload of Play or the Rules then
// failed with "This file couldn't be loaded". The page now names the build files it already loaded and the worker keeps
// the ones that belong to its build (public/sw.js KEEP_LOADED; app/shell/loaded-assets.ts).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import { fillServiceWorker } from "../../scripts/lib/app-shell.mjs";
import { loadedAssetPaths } from "../../app/shell/loaded-assets.ts";

const SCOPE = "https://example.test/dojo-deckbuilder/";
const ASSETS = ["assets/main.js", "assets/home-folder.js", "assets/modal-dialog.js", "assets/play-setup.js", "assets/main.css"];
const ESSENTIAL = ["assets/main.js", "assets/main.css"];

/** The real worker, filled for a tiny build and run against in-memory caches and a network that counts its requests. */
function bootWorker() {
  const source = fillServiceWorker(readFileSync(new URL("../../public/sw.js", import.meta.url), "utf8"), ASSETS, { essential: ESSENTIAL, packs: {} });
  const stores = new Map();
  const keyOf = (request) => (typeof request === "string" ? request : request.url).split("?")[0];
  const cacheNamed = (name) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const store = stores.get(name);
    return {
      match: async (request) => store.get(keyOf(request)),
      put: async (request, response) => { store.set(keyOf(request), response); },
      keys: async () => [...store.keys()].map((url) => new Request(url)),
      delete: async (request) => store.delete(keyOf(request)),
      addAll: async (requests) => { for (const request of requests) store.set(keyOf(request), new Response("kept")); },
    };
  };
  const fetched = [];
  const handlers = {};
  const sandbox = {
    self: { registration: { scope: SCOPE }, location: { origin: new URL(SCOPE).origin }, addEventListener: (type, handler) => { handlers[type] = handler; }, clients: { claim: async () => undefined }, skipWaiting: async () => undefined },
    caches: { open: async (name) => cacheNamed(name), keys: async () => [...stores.keys()], match: async () => undefined, delete: async (name) => stores.delete(name) },
    fetch: async (request) => { fetched.push(keyOf(request)); return new Response("file"); },
    Request, Response, URL, Map, Set, Promise, JSON, Object, Array, Error, setTimeout,
  };
  vm.runInNewContext(source, sandbox);
  /** Post a message to the worker as a page would, and wait for its work to finish. */
  const post = async (data) => {
    const work = [];
    handlers.message({ data, ports: [], waitUntil: (promise) => work.push(promise) });
    await Promise.all(work);
  };
  const kept = async (path) => Boolean(await cacheNamed(`paper-fu-companion-${new URL(SCOPE).pathname}:assets`).match(new URL(path, SCOPE).toString()));
  return { post, kept, fetched };
}

test("the worker keeps the build files a first visit loaded before it took control", async () => {
  const worker = bootWorker();
  await worker.post({ type: "KEEP_LOADED", paths: ["assets/home-folder.js", "assets/modal-dialog.js"] });
  assert.equal(await worker.kept("assets/home-folder.js"), true, "Home's lazy part, loaded before control, is kept");
  assert.equal(await worker.kept("assets/modal-dialog.js"), true, "a shared module later pages reuse is kept");
});

test("the worker keeps only its own build's files, whatever a page names", async () => {
  const worker = bootWorker();
  await worker.post({ type: "KEEP_LOADED", paths: ["assets/not-in-this-build.js", "https://elsewhere.test/x.js", "../secret", 42] });
  assert.equal(await worker.kept("assets/not-in-this-build.js"), false);
  assert.deepEqual(worker.fetched, [], "nothing outside the build list is even requested");
  await worker.post({ type: "KEEP_LOADED", paths: "assets/main.js" });
  assert.deepEqual(worker.fetched, [], "a malformed list is ignored");
});

test("the page names its loaded build files as the worker's paths, and nothing else", () => {
  const loaded = [
    `${SCOPE}assets/home-folder.js`,
    `${SCOPE}assets/main.css?build=abc123`,
    `${SCOPE}assets/fighters/auntie-parry.webp`,
    `${SCOPE}favicon.svg`,
    "https://fonts.example.test/assets/font.css",
    `${SCOPE}assets/play-setup.js`,
    `${SCOPE}assets/play-setup.js`,
  ];
  assert.deepEqual(loadedAssetPaths(loaded, SCOPE), ["assets/home-folder.js", "assets/main.css", "assets/play-setup.js"]);
});

test("the page tells the worker what it loaded once the worker is active, without listening for a takeover", () => {
  const main = readFileSync(new URL("../../src/main.tsx", import.meta.url), "utf8");
  assert.match(main, /serviceWorker\.ready\.then\(\(registration\) => \{\n\s+const paths = loadedAssetPaths\(/, "the list is read once the worker is active, not at load");
  assert.match(main, /postMessage\(\{ type: "KEEP_LOADED", paths \}\)/);
  assert.doesNotMatch(main, /controllerchange/, "an open game is never reloaded on worker activation");
});
