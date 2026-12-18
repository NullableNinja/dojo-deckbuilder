// The service worker shares its origin with other sites (GitHub Pages serves every project of an account from one
// origin), so it names its caches for its own path and only ever reads, replaces or deletes those.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";

function worker(existing = []) {
  const stores = new Map(existing.map((name) => [name, new Map()]));
  const cacheOf = (name) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const map = stores.get(name);
    const key = (request) => (typeof request === "string" ? request : request.url).split("?")[0];
    return { match: async (request) => map.get(key(request)), put: async (request, response) => { map.set(key(request), response); }, addAll: async (requests) => { for (const request of requests) map.set(key(request), new Response("kept")); }, keys: async () => [...map.keys()].map((url) => ({ url })), delete: async (request) => map.delete(key(request)) };
  };
  const caches = { open: async (name) => cacheOf(name), keys: async () => [...stores.keys()], delete: async (name) => stores.delete(name), match: async () => { throw new Error("never read the whole origin"); } };
  const listeners = {};
  const context = {
    self: { registration: { scope: "https://example.github.io/paper-fu/" }, location: { origin: "https://example.github.io" }, addEventListener: (type, run) => { listeners[type] = run; }, skipWaiting: async () => {}, clients: { claim: async () => {}, matchAll: async () => [] } },
    caches, URL, Request: class { constructor(url, init) { this.url = url; Object.assign(this, init); } }, Response, Headers, setTimeout, clearTimeout, Promise,
    fetch: async (request) => new Response(`net:${typeof request === "string" ? request : request.url}`, { status: 200 }),
  };
  const source = readFileSync(new URL("../../public/sw.js", import.meta.url), "utf8")
    .replace("__SW_BUILD__", "b1").replace("__SW_ASSETS__", "[]").replace("__SW_ESSENTIAL__", "[]").replace("__SW_PACKS__", "{}").replace("__SW_FILE_BYTES__", "{}");
  vm.runInNewContext(source, context);
  return { listeners, stores, cacheOf };
}
const run = async (listener, event = {}) => { const waits = []; listener({ ...event, waitUntil: (promise) => waits.push(promise), respondWith: (promise) => waits.push(promise) }); return Promise.all(waits); };

test("caches are named for the app's own path", async () => {
  const sw = worker();
  await run(sw.listeners.install);
  assert.ok(sw.stores.size > 0);
  assert.ok([...sw.stores.keys()].every((name) => name.startsWith("paper-fu-companion-/paper-fu/:")), [...sw.stores.keys()].join());
});

test("activation leaves another site's caches alone and drops this app's unscoped leftovers", async () => {
  const sibling = "paper-fu-companion-/other-site/:abc", leftover = "paper-fu-companion-0123456789abcdef", stranger = "someone-elses-cache";
  const sw = worker([sibling, leftover, "paper-fu-companion-assets", stranger]);
  await run(sw.listeners.activate);
  assert.ok(sw.stores.has(sibling) && sw.stores.has(stranger), "other sites keep theirs");
  assert.ok(!sw.stores.has(leftover) && !sw.stores.has("paper-fu-companion-assets"), "the old unscoped names are gone");
});

test("a page file is answered from this app's own cache, never the whole origin's", async () => {
  const sw = worker();
  const art = "https://example.github.io/paper-fu/art/logo.webp";
  await sw.cacheOf("paper-fu-companion-/paper-fu/:b1").put(art, new Response("kept"));
  const [answer] = await run(sw.listeners.fetch, { request: { method: "GET", url: art, mode: "no-cors" } });
  assert.equal(await answer.text(), "kept");
});
