// The app shell installs the first-paint files. Visited modes are cached as they load and the player can
// prepare additional modes from Settings. Hashed assets are shared between the current and previous builds.
const BUILD = "__SW_BUILD__";
const ASSETS = __SW_ASSETS__;
const ESSENTIAL = __SW_ESSENTIAL__;
const PACKS = __SW_PACKS__;
const FILE_BYTES = __SW_FILE_BYTES__;
const CACHE_PREFIX = "paper-fu-companion-";
const NAVIGATION_WAIT_MS = 4000;
const scopeUrl = new URL(self.registration.scope);
// The origin can be shared with sibling sites (GitHub Pages serves every project of an account from one origin), so
// this app's caches carry its own path, and it reads, replaces and deletes only those, never another site's.
const APP_PREFIX = `${CACHE_PREFIX}${scopeUrl.pathname}:`;
const CACHE_NAME = `${APP_PREFIX}${BUILD}`;
const ASSET_CACHE = `${APP_PREFIX}assets`;
const scoped = (path) => new URL(path, scopeUrl).toString();
const SHELL = scoped("./");
const MANIFEST = scoped("./.offline-build-manifest");
const pending = new Map();

async function keptAsset(cache, path) {
  return cache.match(scoped(path), { ignoreSearch: true, ignoreVary: true });
}

async function downloadAsset(cache, path, priority) {
  if (await keptAsset(cache, path)) return;
  if (!pending.has(path)) {
    pending.set(path, (async () => {
      const request = new Request(scoped(path), { priority });
      const response = await fetch(request);
      if (!response.ok) throw new Error("Offline asset could not be downloaded.");
      await cache.put(request, response);
    })().finally(() => pending.delete(path)));
  }
  await pending.get(path);
}

async function downloadFiles(cache, paths, priority, onProgress = () => {}) {
  let next = 0;
  let loaded = 0;
  let failed = false;
  async function download() {
    while (!failed && next < paths.length) {
      const path = paths[next++];
      try {
        await downloadAsset(cache, path, priority);
        onProgress(++loaded, path);
      } catch {
        failed = true;
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, paths.length) }, download));
  return !failed;
}

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll([new Request(SHELL, { cache: "reload" }), scoped("favicon.svg"), scoped("manifest.webmanifest")]);
    const assets = await caches.open(ASSET_CACHE);
    if (!(await downloadFiles(assets, ESSENTIAL, "low"))) throw new Error("The offline app shell could not be installed.");
    await cache.put(MANIFEST, new Response(JSON.stringify(ASSETS)));
    // The browser activates the first install automatically. A later update waits while a game is open.
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    // Caches from before the names carried the path are this app's own leftovers: dropped once.
    await Promise.all(keys.filter((key) => /^paper-fu-companion-(?:[0-9a-f]{16}|assets)$/.test(key)).map((key) => caches.delete(key)));
    const older = keys.filter((key) => key.startsWith(APP_PREFIX) && key !== CACHE_NAME && key !== ASSET_CACHE);
    const previous = older.pop();
    await Promise.all(older.map((key) => caches.delete(key)));
    const assets = await caches.open(ASSET_CACHE);
    const oldManifest = previous ? await (await caches.open(previous)).match(MANIFEST) : null;
    // Older releases did not write a manifest. Keep their chunks through the first upgrade so a tab left open can play.
    if (!previous || oldManifest) {
      const oldAssets = oldManifest ? await oldManifest.json() : [];
      const listed = new Set([...ASSETS, ...oldAssets].map(scoped));
      const stale = (await assets.keys()).filter((request) => /\.(?:js|css)$/.test(new URL(request.url).pathname) && !listed.has(request.url.split("?")[0]));
      await Promise.all(stale.map((request) => assets.delete(request)));
    }
    await self.clients.claim();
  })());
});

self.addEventListener("message", (event) => {
  const request = event.data;
  if (request?.type === "ACTIVATE_UPDATE") {
    event.waitUntil(self.skipWaiting());
    return;
  }
  if (request?.type === "KEEP_LOADED") {
    // A first visit loads Home and its shared modules before this worker controls the page, so those requests never
    // reach the fetch handler and later pages reuse them from memory: nothing would keep them, and an offline reload of
    // a page the player already opened would fail. The page names what it loaded; only this build's files are kept.
    const known = new Set(ASSETS);
    const paths = Array.isArray(request.paths) ? request.paths.filter((path) => typeof path === "string" && known.has(path)) : [];
    if (paths.length) event.waitUntil(caches.open(ASSET_CACHE).then((cache) => downloadFiles(cache, paths, "low")));
    return;
  }
  const result = event.ports[0];
  if (!result || !Object.hasOwn(PACKS, request?.pack)) return;
  const paths = PACKS[request.pack];
  event.waitUntil((async () => {
    const cache = await caches.open(ASSET_CACHE);
    const missing = (await Promise.all(paths.map(async (path) => (await keptAsset(cache, path)) ? null : path))).filter(Boolean);
    const total = paths.length;
    const starting = total - missing.length;
    let remainingBytes = missing.reduce((bytes, path) => bytes + (FILE_BYTES[path] ?? 0), 0);
    if (request.type === "OFFLINE_STATUS") {
      result.postMessage({ cached: starting, total, remainingBytes, done: true });
      return;
    }
    if (request.type !== "OFFLINE_DOWNLOAD") return;
    let cached = starting;
    result.postMessage({ cached, total, remainingBytes });
    const ok = await downloadFiles(cache, missing, "low", (loaded, path) => {
      cached = starting + loaded;
      remainingBytes -= FILE_BYTES[path] ?? 0;
      result.postMessage({ cached, total, remainingBytes });
    });
    result.postMessage({ cached, total, remainingBytes, done: true, ...(ok ? {} : { error: true }) });
  })().catch(() => result.postMessage({ done: true, error: true })));
});

const fromNetwork = (request, cacheName = CACHE_NAME) => fetch(request).then(async (response) => {
  if (response.ok) {
    const copy = response.clone();
    const cache = await caches.open(cacheName);
    await cache.put(request, copy).catch(() => undefined);
  }
  return response;
});

async function navigation(request) {
  const network = fetch(request);
  const timeout = new Promise((resolve) => { setTimeout(() => resolve(null), NAVIGATION_WAIT_MS); });
  try {
    const response = await Promise.race([network, timeout]);
    // Each worker keeps only its own page, so its offline page and files always match.
    if (response && response.status < 500) return response;
  } catch { /* offline: fall through to the kept page */ }
  return (await (await caches.open(CACHE_NAME)).match(SHELL)) ?? network;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith(scopeUrl.pathname)) return;
  if (/\/(build\.json|sw\.js)$/.test(url.pathname)) return;
  if (url.searchParams.has("build-check")) return;
  if (request.mode === "navigate") { event.respondWith(navigation(request)); return; }
  if (url.pathname.startsWith(`${scopeUrl.pathname}assets/`)) {
    // A deployed stylesheet can add ?build=<sha>; the hash in its filename identifies the contents.
    event.respondWith(caches.open(ASSET_CACHE).then((cache) => cache.match(request, { ignoreSearch: true, ignoreVary: true })).then((kept) => kept ?? fromNetwork(request, ASSET_CACHE)));
    return;
  }
  event.respondWith(caches.open(CACHE_NAME).then((cache) => cache.match(request)).then((kept) => {
    const fresh = fromNetwork(request);
    if (kept) { event.waitUntil(fresh.catch(() => undefined)); return kept; }
    return fresh;
  }));
});
