// The Pages path follows the repository name (repository move, Dec 12): the build's base, and with it the service
// worker's scope, the manifest (relative start_url and scope), route preloads and the sign-in redirect.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pagesBase } from "../../scripts/lib/pages-base.mjs";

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
