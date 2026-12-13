// A stale tab reloads itself once after a deploy, never in a loop.
import assert from "node:assert/strict";
import test from "node:test";
import { claimStaleBuildReload, STALE_BUILD_WINDOW_MS } from "../../app/shell/stale-build.ts";

const memoryStore = () => { const data = new Map(); return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) }; };

test("the first failed file load may reload the page", () => {
  assert.equal(claimStaleBuildReload(memoryStore(), 1_000_000), true);
});

test("a second failure inside the window does not reload again", () => {
  const store = memoryStore();
  assert.equal(claimStaleBuildReload(store, 1_000_000), true);
  assert.equal(claimStaleBuildReload(store, 1_000_000 + STALE_BUILD_WINDOW_MS - 1), false);
});

test("after the window passes, a later deploy may reload once more", () => {
  const store = memoryStore();
  claimStaleBuildReload(store, 1_000_000);
  assert.equal(claimStaleBuildReload(store, 1_000_000 + STALE_BUILD_WINDOW_MS), true);
});

test("blocked or missing storage never auto-reloads, so a page cannot loop", () => {
  assert.equal(claimStaleBuildReload(null, 5), false);
  const blocked = { getItem() { throw new Error("denied"); }, setItem() { throw new Error("denied"); } };
  assert.equal(claimStaleBuildReload(blocked, 5), false);
});

test("the build check confirms a new version only when the served page names different game files", async () => {
  const { servedBuildDiffers } = await import("../../app/shell/stale-build.ts");
  const page = (hash) => `<script type="module" crossorigin src="/assets/index-${hash}.js"></script>`;
  assert.equal(servedBuildDiffers(["/assets/index-aaa.js"], page("bbb")), true);
  assert.equal(servedBuildDiffers(["/assets/index-aaa.js"], page("aaa")), false);
  assert.equal(servedBuildDiffers(["/assets/index-aaa.js"], "offline"), false);
});

test("the build check asks the network with a unique address the service worker passes through", async () => {
  const { buildCheckUrl, BUILD_CHECK_PARAM } = await import("../../app/shell/stale-build.ts");
  const { readFileSync } = await import("node:fs");
  const url = new URL(buildCheckUrl("/dojo-deckbuilder/", 42), "https://example.test");
  assert.equal(url.pathname, "/dojo-deckbuilder/");
  assert.equal(url.searchParams.get(BUILD_CHECK_PARAM), "42");
  assert.notEqual(buildCheckUrl("/x/", 1), buildCheckUrl("/x/", 2));
  assert.ok(readFileSync(new URL("../../public/sw.js", import.meta.url), "utf8").includes(`url.searchParams.has("${BUILD_CHECK_PARAM}")`));
});
