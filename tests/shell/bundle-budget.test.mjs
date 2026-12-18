// The load budgets (scripts/check/check-bundle-budget.mjs, run by `npm run build`): the checker itself, on a made-up build.
import { test } from "node:test";
import assert from "node:assert/strict";
import { BUDGETS, checkShell, shellFiles, staticClosure } from "../../scripts/check/check-bundle-budget.mjs";

const html = `<script type="module" crossorigin src="/base/assets/main-1.js"></script>
<link rel="modulepreload" crossorigin href="/base/assets/react-2.js">
<link rel="stylesheet" crossorigin href="/base/assets/main-3.css">`;

test("the shell is the entry, its modulepreloads and everything they import statically, never a lazy chunk", () => {
  const files = {
    "main-1.js": `import{a}from"./shared-4.js";import"./side-5.js";const p=()=>import("./lazy-6.js");`,
    "react-2.js": "export const r=1;",
    "shared-4.js": `export{b}from"./deep-7.js";export const a=1;`,
    "side-5.js": "", "deep-7.js": "export const b=2;", "lazy-6.js": `import"./never-8.js";`,
  };
  const shell = shellFiles(html, (file) => files[file]);
  assert.deepEqual(shell.js, ["deep-7.js", "main-1.js", "react-2.js", "shared-4.js", "side-5.js"]);
  assert.deepEqual(shell.css, ["main-3.css"]);
  assert.deepEqual(staticClosure(["lazy-6.js"], (file) => files[file] ?? "").sort(), ["lazy-6.js", "never-8.js"]);
});

test("a card database in the shell fails, by name", () => {
  const database = JSON.stringify(Array.from({ length: 80 }, (_, index) => ({ id: index, sourceRulesVersion: "v2.3" })));
  const { problems } = checkShell({ js: ["main-1.js"], css: [] }, () => `const cards=${database};`);
  assert.equal(problems.length, 1);
  assert.match(problems[0], /base card catalog/);
});

test("a shell over the JavaScript budget fails; one within it passes", () => {
  let seed = 1;
  const noise = (bytes) => Array.from({ length: bytes }, () => String.fromCharCode(33 + ((seed = (seed * 48271) % 2147483647) % 90))).join("");
  const big = noise(BUDGETS.shellJsGzip * 2); // 90 printable characters: gzip keeps about 82% of it
  assert.match(checkShell({ js: ["big.js"], css: [] }, () => big).problems.join("\n"), /first-paint JS/);
  assert.deepEqual(checkShell({ js: ["small.js"], css: [] }, () => "export const ok = true;").problems, []);
});

test("a Story route counts only what it adds on top of the shell and the routes before it", async () => {
  const { checkStoryRoutes, routeFiles, chunkName } = await import("../../scripts/check/check-bundle-budget.mjs");
  assert.equal(chunkName("story-home-Bd43_KA4.js"), "story-home");
  const files = {
    "main-1.js": `import"./shared-4.js";const p=()=>import("./board-A1b2C3d4.js");`, "shared-4.js": "",
    "board-A1b2C3d4.js": `import"./shared-4.js";import"./decks-Z9y8X7w6.js";const w=()=>import("./watch-Q1w2E3r4.js");`,
    "board-A1b2C3d4.css": ".board{}", "decks-Z9y8X7w6.js": "export const d=1;",
    "watch-Q1w2E3r4.js": `import"./decks-Z9y8X7w6.js";import"./engine-P0o9I8u7.js";`,
    "engine-P0o9I8u7.js": `const r=${JSON.stringify(Array.from({ length: 60 }, () => ({ resolver: "x" })))};`.repeat(4),
  };
  const read = (file) => files[file];
  const assets = Object.keys(files);
  const shell = { js: ["main-1.js", "shared-4.js"], css: [] };
  assert.deepEqual(routeFiles("board", assets, read, shell.js), { js: ["board-A1b2C3d4.js", "decks-Z9y8X7w6.js"], css: ["board-A1b2C3d4.css"] });
  const routes = [
    { name: "Board", entry: "board", after: [], jsGzip: 10_000, cssGzip: 1_000, forbid: ["resolver"] },
    { name: "Watch", entry: "watch", after: ["board"], jsGzip: 10_000, cssGzip: 1_000, forbid: [] },
  ];
  const [board, watch] = checkStoryRoutes(shell, assets, read, routes);
  assert.deepEqual(board.problems, []);
  assert.deepEqual(watch.files.js, ["engine-P0o9I8u7.js", "watch-Q1w2E3r4.js"], "the decks chunk came with the board");
  const strict = checkStoryRoutes(shell, assets, read, [{ ...routes[1], jsGzip: 10, forbid: ["resolver"] }])[0].problems.join("\n");
  assert.match(strict, /over its 0\.0 KB budget/);
  assert.match(strict, /structured card effects/);
  assert.match(checkStoryRoutes(shell, assets, read, [{ ...routes[0], entry: "gone" }])[0].problems[0], /no chunk named gone/);
});

test("the published site is summed file by file, and passing the 600 MB guard fails", async () => {
  const { checkSite, siteBytes } = await import("../../scripts/check/check-bundle-budget.mjs");
  const { mkdtempSync, mkdirSync, writeFileSync } = await import("node:fs");
  const { join } = await import("node:path");
  const { tmpdir } = await import("node:os");
  const dist = mkdtempSync(join(tmpdir(), "site-"));
  mkdirSync(join(dist, "assets"));
  writeFileSync(join(dist, "index.html"), "x".repeat(10));
  writeFileSync(join(dist, "assets", "a.avif"), "y".repeat(25));
  assert.equal(siteBytes(dist), 35);
  assert.equal(BUDGETS.siteRaw, 600 * 1024 * 1024);
  assert.deepEqual(checkSite(BUDGETS.siteRaw), []);
  assert.match(checkSite(BUDGETS.siteRaw + 1)[0], /published site is 600\.0 MB, over the 600 MB guard/);
});
