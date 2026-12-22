// The installable app (docs/platform-plan.md, section 3): manifest, icons, per-theme status bar, the Content-Security-
// Policy and the service worker's offline list (scripts/lib/app-shell.mjs).
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { contentSecurityPolicy, fillServiceWorker, inlineScriptHashes, shellAssets, supabaseHost, withContentSecurityPolicy } from "../../scripts/lib/app-shell.mjs";
import { mayPrefetch } from "../../app/shell/prefetch-network.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("the manifest installs a standalone app that turns freely with a real maskable icon", () => {
  const manifest = JSON.parse(read("public/manifest.webmanifest"));
  assert.equal(manifest.display, "standalone");
  assert.equal(manifest.orientation, undefined, "no lock: the sideways layouts (W2-01) reach the installed app (app feel #8)");
  assert.equal(manifest.start_url, "./#home");
  assert.equal(manifest.scope, "./");
  assert.ok(manifest.id);
  for (const icon of manifest.icons) assert.ok(existsSync(new URL(`../../public/${icon.src}`, import.meta.url)), icon.src);
  assert.ok(manifest.icons.some((icon) => icon.purpose === "maskable" && icon.sizes === "512x512" && icon.type === "image/png"));
  assert.ok(manifest.icons.some((icon) => icon.purpose === "any" && icon.sizes === "192x192"));
  assert.ok(!manifest.icons.some((icon) => /any maskable/.test(icon.purpose)), "one image is never both");
});

test("the page has a status bar colour per theme and the iOS install tags", () => {
  const html = read("index.html");
  assert.match(html, /<meta name="theme-color" content="#fffaf0" media="\(prefers-color-scheme: light\)"/);
  assert.match(html, /<meta name="theme-color" content="#181a1e" media="\(prefers-color-scheme: dark\)"/);
  assert.match(html, /querySelectorAll\('meta\[name="theme-color"\]'\)/, "the player's chosen theme sets both");
  assert.match(html, /rel="apple-touch-icon" href="%BASE_URL%icons\/apple-touch-icon.png"/);
  assert.match(html, /apple-mobile-web-app-capable/);
});

test("the policy allows only the site, plus the one Supabase project when sign-in is configured", () => {
  const off = contentSecurityPolicy();
  assert.match(off, /connect-src 'self';/);
  assert.match(off, /script-src 'self';/);
  assert.match(off, /object-src 'none'/);
  assert.doesNotMatch(off, /unsafe-eval/);
  assert.match(off, /script-src-attr 'none'/, "no inline event handlers");
  assert.match(off, /upgrade-insecure-requests/);
  assert.match(contentSecurityPolicy({ connectHost: "abc.supabase.co" }), /connect-src 'self' https:\/\/abc\.supabase\.co;/);
  assert.equal(supabaseHost("https://abc.supabase.co"), "abc.supabase.co");
  assert.equal(supabaseHost("http://abc.supabase.co"), null);
  assert.equal(supabaseHost(undefined), null);
  assert.equal(supabaseHost("not a url"), null);
});

test("the inline theme script is allowed by its exact hash, and nothing else inline", () => {
  const body = "\n      (function () { document.documentElement.dataset.theme = 'dark'; })();\n    ";
  const html = `<html><head><script>${body}</script><script type="application/ld+json">{"a":1}</script><script type="module" src="/x.js"></script></head></html>`;
  assert.deepEqual(inlineScriptHashes(html), [`'sha256-${createHash("sha256").update(body).digest("base64")}'`]);
  const withPolicy = withContentSecurityPolicy(html, { connectHost: null });
  assert.ok(withPolicy.indexOf("Content-Security-Policy") < withPolicy.indexOf("<script>"), "the policy comes before every script");
  assert.equal(inlineScriptHashes(read("index.html")).length, 1, "index.html has exactly one inline script (the theme)");
});

test("the worker keeps every file the game page can load, and only those", () => {
  const chunk = (fileName, extra = {}) => ({ type: "chunk", fileName, imports: [], dynamicImports: [], isEntry: false, ...extra });
  const bundle = {
    "assets/main.js": chunk("assets/main.js", { isEntry: true, name: "main", imports: ["assets/react.js"], dynamicImports: ["assets/playtest.js"], viteMetadata: { importedCss: new Set(["assets/main.css"]) } }),
    "assets/react.js": chunk("assets/react.js"),
    "assets/playtest.js": chunk("assets/playtest.js", { viteMetadata: { importedCss: new Set(["assets/playtest.css"]) } }),
    "assets/other-page.js": chunk("assets/other-page.js", { isEntry: true, name: "other-page" }),
    "assets/card.webp": { type: "asset", fileName: "assets/card.webp" },
  };
  const assets = shellAssets(bundle);
  assert.deepEqual(assets, ["assets/main.css", "assets/main.js", "assets/playtest.css", "assets/playtest.js", "assets/react.js"]);
  const essential = shellAssets(bundle, "main", false);
  assert.deepEqual(essential, ["assets/main.css", "assets/main.js", "assets/react.js"]);
  const packs = { play: ["assets/playtest.css", "assets/playtest.js"] };
  const worker = fillServiceWorker(read("public/sw.js"), assets, { essential, packs });
  assert.doesNotMatch(worker, /__SW_/);
  assert.match(worker, /const ASSETS = \["assets\/main\.css",/);
  assert.ok(worker.includes(`const ESSENTIAL = ${JSON.stringify(essential)};`));
  assert.ok(worker.includes(`const PACKS = ${JSON.stringify(packs)};`));
  const other = fillServiceWorker(read("public/sw.js"), [...assets, "assets/new.js"]);
  assert.notEqual(worker.match(/const BUILD = "(\w+)"/)[1], other.match(/const BUILD = "(\w+)"/)[1], "a new build gets a new cache");
});

test("the worker never touches saves, never keeps an old build, and leaves build checks to the network", () => {
  const worker = read("public/sw.js");
  assert.doesNotMatch(worker, /localStorage|indexedDB/);
  assert.match(worker, /key !== CACHE_NAME && key !== ASSET_CACHE/, "the current shell and shared assets are preserved");
  assert.match(worker, /const previous = older\.pop\(\)/, "one previous build is kept for open tabs");
  assert.match(worker, /build\\\.json\|sw\\\.js/);
  assert.match(worker, /if \(url\.searchParams\.has\("build-check"\)\) return;/, "the page's build check skips every cache");
  assert.match(worker, /request\.mode === "navigate"\) \{ event\.respondWith\(navigation/);
  assert.match(read("src/main.tsx"), /updateViaCache: "none"/);
});

test("the worker loads the essential shell and only updates an open game on request", () => {
  const main = read("src/main.tsx");
  const worker = read("public/sw.js");
  const settings = read("app/shell/offline-settings.tsx");
  assert.doesNotMatch(main, /controllerchange/, "the main entry never reloads an open game on worker activation");
  assert.match(worker, /downloadFiles\(assets, ESSENTIAL, "low"\)/);
  assert.match(worker, /request\?\.type === "ACTIVATE_UPDATE"/);
  assert.match(settings, /waiting\.postMessage\(\{ type: "ACTIVATE_UPDATE" \}\)/);
  assert.match(settings, /OFFLINE_DOWNLOAD/);
});

test("optional prefetch yields to offline, data-saving and constrained connections", () => {
  assert.equal(mayPrefetch({ onLine: true }), true);
  assert.equal(mayPrefetch({ onLine: false }), false);
  assert.equal(mayPrefetch({ onLine: true, connection: { saveData: true, effectiveType: "4g" } }), false);
  assert.equal(mayPrefetch({ onLine: true, connection: { effectiveType: "3g" } }), false);
  assert.equal(mayPrefetch({ onLine: true, connection: { effectiveType: "4g" } }), true);
});
