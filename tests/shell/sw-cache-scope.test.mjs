// The service worker shares its origin with other sites (GitHub Pages), so it names its caches for its own path, reads
// only its own caches, and serves only entries it stamped: a response another site put in the origin's caches is
// never handed to the game.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";

function worker() {
  const stores = new Map();
  const cacheOf = (name) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const map = stores.get(name);
    const key = (request) => (typeof request === "string" ? request : request.url).split("?")[0];
    return { match: async (request) => map.get(key(request)), put: async (request, response) => { map.set(key(request), response); }, keys: async () => [...map.keys()].map((url) => ({ url })), delete: async (request) => map.delete(key(request)) };
  };
  const caches = { open: async (name) => cacheOf(name), keys: async () => [...stores.keys()], delete: async (name) => stores.delete(name), match: async () => { throw new Error("never read the whole origin"); } };
  const listeners = {};
  const fetched = [];
  const context = {
    self: { registration: { scope: "https://example.github.io/paper-fu/" }, location: { origin: "https://example.github.io" }, addEventListener: (type, run) => { listeners[type] = run; }, skipWaiting: async () => {}, clients: { claim: async () => {} } },
    caches, URL, Request: class { constructor(url, init) { this.url = url; Object.assign(this, init); } }, Response, Headers, setTimeout, Promise,
    fetch: async (request) => { const url = typeof request === "string" ? request : request.url; fetched.push(url); const response = new Response(`net:${url}`, { status: 200 }); Object.defineProperty(response, "url", { value: url }); Object.defineProperty(response, "type", { value: "basic" }); return response; },
  };
  context.self.caches = caches;
  vm.runInNewContext(readFileSync(new URL("../../public/sw.js", import.meta.url), "utf8").replace("__SW_BUILD__", "b1").replace("__SW_ASSETS__", "[]"), context);
  return { listeners, stores, fetched, cacheOf };
}
const request = (url) => ({ method: "GET", url, mode: "no-cors" });
async function respond(sw, url) {
  let answer; const waits = [];
  sw.listeners.fetch({ request: request(url), respondWith: (promise) => { answer = promise; }, waitUntil: (promise) => waits.push(promise) });
  await Promise.all(waits);
  return answer && (await answer).text();
}

test("caches are named for the app's own path", async () => {
  const sw = worker();
  sw.listeners.install({ waitUntil: () => {} });
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.ok([...sw.stores.keys()].every((name) => name.startsWith("paper-fu-companion-/paper-fu/:")), [...sw.stores.keys()].join());
});

test("an entry another site planted, unstamped, is never served", async () => {
  const sw = worker();
  const art = "https://example.github.io/paper-fu/art/logo.webp";
  await sw.cacheOf("paper-fu-companion-/paper-fu/:b1").put(art, new Response("planted"));
  assert.equal(await respond(sw, art), `net:${art}`, "the network answers instead");
  const kept = await sw.cacheOf("paper-fu-companion-/paper-fu/:b1").match(art);
  assert.equal(kept.headers.get("x-paper-fu-cache"), "/paper-fu/", "what it keeps now carries its stamp");
  sw.fetched.length = 0;
  assert.equal(await respond(sw, art), `net:${art}`);
  assert.equal(sw.fetched.length, 1, "served from its own stamped copy (refreshed in the background)");
});
