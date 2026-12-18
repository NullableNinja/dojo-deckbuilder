// The Pages path follows the repository name (repository move, Dec 12): the build's base, and with it the service
// worker's scope, the manifest (relative start_url and scope), route preloads and the sign-in redirect.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { builtBase, pagesBase } from "../../scripts/lib/pages-base.mjs";
import { serveDist } from "../../scripts/measure/perf-audit.mjs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("the base is the repository's name from GITHUB_REPOSITORY, and the game's own name locally", () => {
  assert.equal(pagesBase("NullableNinja/dojo-deckbuilder"), "/dojo-deckbuilder/");
  assert.equal(pagesBase("someone/my-fork"), "/my-fork/");
  assert.equal(pagesBase(null), "/dojo-deckbuilder/"); // null, not undefined: undefined would read CI's GITHUB_REPOSITORY
  assert.equal(pagesBase(""), "/dojo-deckbuilder/");
});

test("the page, manifest and service worker name no repository path of their own", () => {
  const manifest = JSON.parse(read("public/manifest.webmanifest"));
  assert.equal(manifest.scope, "./");
  assert.ok(manifest.start_url.startsWith("./"), "start_url is relative to the base");
  assert.ok(read("index.html").includes("https://nullableninja.github.io%BASE_URL%"), "canonical and og:url follow the base");
  assert.ok(!/-v2/.test(read("public/sw.js")), "the service worker's cache names carry no repository name");
  assert.match(read("public/sw.js"), /const CACHE_PREFIX = "paper-fu-companion-";/, "not dojo-deckbuilder-companion-: the classic game deletes caches with that prefix");
  const page = read("index.html").split("\n").filter((line) => !line.includes('localStorage.getItem("dojo-deckbuilder-v2:'));
  assert.ok(!page.some((line) => line.includes("-v2")), "only the pre-move theme record is read under the old name");
});

test("the shell check serves the build at the same base, so it passes with GITHUB_REPOSITORY set", () => {
  const check = read("scripts/check/shell-check.mjs");
  assert.match(check, /import \{ pagesBase \} from "\.\.\/lib\/pages-base\.mjs";/);
  assert.match(check, /base: `http:\/\/localhost:\$\{port\}\$\{pagesBase\(\)\}`/);
  assert.doesNotMatch(check, /localhost:\$\{port\}\/dojo-deckbuilder\//, "no hard-coded repository path");
});

test("a built site's base is read from its index.html, whatever repository it was built for", () => {
  const page = (base) => `<link rel="icon" href="${base}favicon.svg"><script type="module" src="${base}assets/main-x.js"></script>`;
  assert.equal(builtBase(page(pagesBase("someone/paper-fu-fork"))), "/paper-fu-fork/");
  assert.equal(builtBase(page("/dojo-deckbuilder/")), "/dojo-deckbuilder/");
  assert.equal(builtBase("<p>no assets</p>", "/fallback/"), "/fallback/");
});

test("the probes' server serves a fork's build at the fork's path, and the probes open it there", async () => {
  const dist = mkdtempSync(join(tmpdir(), "pages-base-"));
  mkdirSync(join(dist, "assets"));
  const base = pagesBase("someone/paper-fu-fork");
  writeFileSync(join(dist, "index.html"), `<!doctype html><script type="module" src="${base}assets/main.js"></script><p>fork</p>`);
  writeFileSync(join(dist, "assets", "main.js"), "export {};");
  const server = await serveDist(dist);
  try {
    assert.equal(server.base, "/paper-fu-fork/");
    assert.equal((await fetch(`${server.origin}/paper-fu-fork/`)).status, 200);
    assert.equal((await fetch(`${server.origin}/paper-fu-fork/assets/main.js`)).status, 200);
    assert.equal((await fetch(`${server.origin}/dojo-deckbuilder/`)).status, 404, "no hard-coded game path");
  } finally {
    server.close();
  }
  for (const probe of ["a11y-axe", "a11y-manual", "route-smoke", "shots", "shots-notes-check"]) {
    const source = read(`scripts/probes/${probe}.mjs`);
    assert.match(source, /\$\{server\.origin\}\$\{server\.base\}/, `${probe} opens the site at the served base`);
    assert.doesNotMatch(source, /server\.origin\}\/dojo-deckbuilder\//, `${probe} names no repository path`);
  }
  assert.doesNotMatch(read("scripts/measure/perf-audit.mjs"), /const BASE = "\/dojo-deckbuilder\/"/);
});
