// The route table (app/shell/routes.ts): one row per page, one line per row, sorted by hash; the shell only reads it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { routeTableRows, routeModules, ROUTE_MODULES } from "../../scripts/lib/route-preload.mjs";
import { parseRoute, readRoute, serializeRoute, topLevelRoute } from "../../app/shell/routing.ts";
import { shellAppSource } from "../helpers/shell-source.mjs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const table = read("app/shell/routes.ts");
const rows = routeTableRows(table);
/** Every page id, from the SitePage union in routing.ts. */
const SITE_PAGES = [...read("app/shell/routing.ts").match(/export type SitePage =([^;]+);/)[1].matchAll(/"([^"]+)"/g)].map((match) => match[1]);

test("every page has exactly one row, and every row's module is a file", () => {
  const drawn = rows.flatMap((row) => {
    const line = table.split("\n").find((text) => text.includes(`row({ hash: "${row.hash}"`));
    const also = line.match(/also: "([^"]+)"/)?.[1];
    return also ? [row.id, also] : [row.id];
  });
  assert.deepEqual([...drawn].sort(), [...SITE_PAGES].sort(), "each page id is drawn by one row");
  assert.equal(rows.length, (table.match(/\brow\(\{/g) ?? []).length, "each row sits on its own line");
  for (const row of rows) {
    if (row.id === "home") { assert.match(table, /hash: "home", id: "home", loading: "none", page: "shell"/, "Home is the shell's own page"); continue; }
    assert.ok(row.module, `${row.hash}: a lazily imported page`);
    assert.ok(existsSync(new URL(`../../${row.module}`, import.meta.url)), `${row.hash}: ${row.module}`);
  }
});

test("the table is append-only: one route per line, sorted by hash", () => {
  const hashes = rows.map((row) => row.hash);
  assert.deepEqual(hashes, [...hashes].sort(), "sorted by hash");
  assert.equal(new Set(hashes).size, hashes.length, "no hash twice");
  for (const line of table.split("\n").filter((text) => text.includes("row({ hash:"))) assert.match(line, /^ {2}row\(\{ .* \}\),$/, "one whole row per line");
});

test("every row's hash and preload aliases open its page, and its page's own address uses its hash", () => {
  assert.ok(rows.length > 0 && rows.some((row) => row.preload.length), "rows with preload aliases to open");
  for (const row of rows) {
    assert.equal(parseRoute(`#${row.hash}`).page, row.id, `#${row.hash}`);
    // Today's desks are written under Today (#today/jobs; the menu, lane 38), Fight a Friend under Play (#play/friend)
    // and Kata Problems under The Fundamentals (#fundamentals/practice; modes 13 -> 11); their own hash still opens them.
    const written = serializeRoute(topLevelRoute(row.id)).slice(1).split("/");
    const inside = { duel: ["play", "friend"], kata: ["fundamentals", "practice"] }[row.id];
    if (row.id !== "home") assert.ok(written[0] === row.hash || (written[0] === "today" && written[1] === row.hash) || (inside && written[0] === inside[0] && written[1] === inside[1]), `${row.id} is written as #${row.hash}`);
    for (const alias of row.preload) assert.equal(parseRoute(`#${alias}`).page, row.id === "settings" && alias === "save" ? "save" : row.id, `#${alias} opens ${row.id}`);
  }
});

test("the route preload map is derived from the table and covers every shipped page", () => {
  assert.deepEqual(ROUTE_MODULES, routeModules(rows));
  assert.deepEqual(Object.keys(ROUTE_MODULES).sort(), ["bulletin", "campaigns", "card", "cards", "cases", "collection", "daily", "duel", "fieldtest", "forge", "fundamentals", "glossary", "house-rules", "jobs", "kata", "ladder", "learn", "manual", "personnel", "play", "playtest", "printing", "quickstart", "replay", "review", "rules", "rulings", "save", "search", "settings", "story", "today"].sort());
  assert.equal(ROUTE_MODULES.lab, undefined, "the Design Lab never ships, so it has no preload");
  assert.equal(ROUTE_MODULES.home, undefined, "Home is the shell");
});

test("the shell reads the table: no page is imported or switched on by name in companion-app.tsx", () => {
  const shell = shellAppSource();
  for (const row of rows.filter((entry) => entry.module)) {
    const name = row.module.replace(/^app\/shell\//, "./").replace(/^app\//, "../").replace(/\.tsx?$/, "");
    assert.ok(!shell.includes(`lazyWithRetry(() => import("${name}")`), `${row.hash}: loaded by the table, not the shell`);
  }
  assert.doesNotMatch(shell, /route\.page === "(cards|rules|forge|kata|settings|lab)" && </, "no per-page render switch");
  assert.match(shell, /const routed = routeOf\(route\.page\);/);
  assert.match(shell, /document\.title = documentTitle\(view\);/);
});

test("internal pages redirect with replace, so Back does not bounce", () => {
  const shell = shellAppSource();
  assert.match(table, /hash: "lab", id: "lab", loading: "none", gate: "dev", page: import\.meta\.env\.DEV \? lazyWithRetry\(\(\) => import\("\.\.\/labs\/design-lab"\)\) : null/, "the Lab's import is dead code in production");
  assert.match(shell, /const publicRoute = \(route: SiteRoute\): SiteRoute => \(routeOf\(route\.page\)\?\.gate === "dev" && !import\.meta\.env\.DEV \? \{ page: "home" \} : route\);/);
  assert.match(shell, /const shown = publicRoute\(next\);\s*if \(shown !== next\) replaceRoute\(shown\);/);
});

test("old addresses are rewritten in place (replaceState), never pushed", () => {
  const calls = [];
  const history = { state: null, replaceState: (_state, _title, hash) => { calls.push(["replace", hash]); location.hash = hash; }, pushState: (_state, _title, hash) => calls.push(["push", hash]) };
  const location = { hash: "" };
  const previous = globalThis.window;
  globalThis.window = { location, history };
  try {
    for (const [old, now] of [["#playtest", "#play"], ["#glossary/merit", "#manual/terms/merit"], ["#wardrobe", "#collection/wardrobe"], ["#campaigns/story/ii", "#campaigns/story/board"]]) {
      calls.length = 0;
      location.hash = old;
      readRoute();
      assert.deepEqual(calls, [["replace", now]], old);
    }
  } finally {
    globalThis.window = previous;
  }
});
