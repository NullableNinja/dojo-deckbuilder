// The app-shell service worker (docs/platform-plan.md, section 3). The build fills in its id and the list of its own
// scripts and styles (scripts/lib/app-shell.mjs). It only ever touches its own caches, never a save.
//   - Install keeps this build's page and files, so the game opens with no connection.
//   - Every build has its own page cache; activating deletes every older one, so an old version is never kept.
//   - Content-hashed files live in one shared cache: a deploy only downloads the files that changed, and activating
//     drops the files the new build no longer lists.
//   - Pages are asked of the network first (with a short wait), so a new deploy shows on the next online visit; offline,
//     the page this build kept at install opens, so the page and its files always match.
//   - The origin may be shared with other sites (GitHub Pages serves sibling projects from it), so caches are named for
//     this app's own path, only this app's caches are ever read, and only entries this worker stamped are served: a
//     response another site put in the origin's caches is never handed to this game.
const BUILD = "__SW_BUILD__";
const ASSETS = __SW_ASSETS__;
// Not "dojo-deckbuilder-companion-": the classic game on the same origin deletes caches with that prefix.
const CACHE_PREFIX = "paper-fu-companion-";
const NAVIGATION_WAIT_MS = 4000;
const scopeUrl = new URL(self.registration.scope);
const scoped = (path) => new URL(path, scopeUrl).toString();
const SHELL = scoped("./");
/** This app's caches: version-scoped to its own base path, so a sibling site on the origin never shares one. */
const APP_PREFIX = `${CACHE_PREFIX}${scopeUrl.pathname}:`;
const CACHE_NAME = `${APP_PREFIX}${BUILD}`;
const ASSET_CACHE = `${APP_PREFIX}assets`;
/** The stamp this worker puts on every entry it writes; an entry without it is not served. */
const STAMP_HEADER = "x-paper-fu-cache";
const STAMP = scopeUrl.pathname;

/** Whether a kept response is one this worker wrote: stamped by it, for a URL inside this app's scope. */
const ours = (response) => Boolean(response) && response.headers.get(STAMP_HEADER) === STAMP && (!response.url || response.url.startsWith(scopeUrl.href));
/** A copy of a response carrying this worker's stamp. */
async function stamped(response) {
  const headers = new Headers(response.headers);
  headers.set(STAMP_HEADER, STAMP);
  return new Response(await response.blob(), { status: response.status, statusText: response.statusText, headers });
}
/** Fetch `url` and keep it, stamped, in `cache` (an ok, same-origin answer only). */
async function keep(cache, url) {
  const response = await fetch(new Request(url, { cache: "reload" }));
  if (!response.ok || response.type !== "basic") throw new Error(`not kept: ${url}`);
  await cache.put(url, await stamped(response));
}
/** A stamped entry of one of this app's caches, or undefined. */
async function kept(cacheName, request, options) {
  const response = await (await caches.open(cacheName)).match(request, options);
  return ours(response) ? response : undefined;
}

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await Promise.all([SHELL, scoped("favicon.svg"), scoped("manifest.webmanifest")].map((url) => keep(cache, url)));
    // The game's scripts and styles, fetching only what the shared cache lacks. Best effort: one missing file never
    // blocks the update (it is fetched when a screen asks for it).
    const assets = await caches.open(ASSET_CACHE);
    await Promise.all(ASSETS.map(async (path) => { if (!ours(await assets.match(scoped(path)))) await keep(assets, scoped(path)).catch(() => undefined); }));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    // Only this app's own older caches: another site's on the origin (and its unscoped names) are left alone.
    await Promise.all(keys.filter((key) => key.startsWith(APP_PREFIX) && key !== CACHE_NAME && key !== ASSET_CACHE).map((key) => caches.delete(key)));
    const assets = await caches.open(ASSET_CACHE), listed = new Set(ASSETS.map(scoped));
    await Promise.all((await assets.keys()).filter((request) => !listed.has(request.url.split("?")[0])).map((request) => assets.delete(request)));
    await self.clients.claim();
  })());
});

const fromNetwork = (request, cacheName = CACHE_NAME) => fetch(request).then(async (response) => {
  if (response.ok && response.type === "basic") { const copy = await stamped(response.clone()); const cache = await caches.open(cacheName); await cache.put(request, copy).catch(() => undefined); }
  return response;
});

async function navigation(request) {
  const network = fetch(request);
  const timeout = new Promise((resolve) => { setTimeout(() => resolve(null), NAVIGATION_WAIT_MS); });
  try {
    const response = await Promise.race([network, timeout]);
    // A page from the network is never kept here: it may belong to a newer deploy whose files this worker does not
    // hold, which would leave a blank page offline. Each worker keeps only the page of its own build (install).
    if (response) return response;
  } catch { /* offline: fall through to the kept page */ }
  return (await kept(CACHE_NAME, SHELL)) ?? network;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith(scopeUrl.pathname)) return;
  if (/\/(build\.json|sw\.js)$/.test(url.pathname)) return;
  // The page's build check (app/shell/stale-build.ts) must see the deployed page, and must never be kept here.
  if (url.searchParams.has("build-check")) return;
  if (request.mode === "navigate") { event.respondWith(navigation(request)); return; }
  if (url.pathname.startsWith(`${scopeUrl.pathname}assets/`)) {
    // Stylesheets carry ?build=<sha> from the deploy stamp; the file name alone identifies the content. A host that
    // answers with Vary: Origin (vite preview, some CDNs) would otherwise miss every kept module script offline.
    event.respondWith(kept(ASSET_CACHE, request, { ignoreSearch: true, ignoreVary: true }).then((hit) => hit ?? fromNetwork(request, ASSET_CACHE)));
    return;
  }
  // Other files (art, sounds, data): a kept copy at once, refreshed in the background.
  event.respondWith(kept(CACHE_NAME, request).then((hit) => {
    const fresh = fromNetwork(request);
    if (hit) { event.waitUntil(fresh.catch(() => undefined)); return hit; }
    return fresh;
  }));
});
