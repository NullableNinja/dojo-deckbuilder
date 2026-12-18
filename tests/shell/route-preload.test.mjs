// Route preloading (scripts/lib/route-preload.mjs): a cold visit asks for its page's files in parallel with the shell.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { compactMap, preloadScript, ROUTE_MODULES, routeKey, routePreloads, withRoutePreload } from "../../scripts/lib/route-preload.mjs";
import { serializeRoute } from "../../app/shell/routing.ts";

const routeTable = readFileSync(new URL("../../app/shell/routes.ts", import.meta.url), "utf8");

test("every preloaded module exists and is one the route table loads lazily", () => {
  for (const [key, module] of Object.entries(ROUTE_MODULES)) {
    assert.ok(existsSync(new URL(`../../${module}`, import.meta.url)), `${key}: ${module}`);
    const name = module.replace(/^app\/shell\//, "./").replace(/^app\//, "../").replace(/\.tsx?$/, "");
    assert.ok(routeTable.includes(`import("${name}")`), `${key}: routes.ts imports ${name} lazily`);
  }
});

test("every page's own address has a preload, except Home (the shell) and internal pages", () => {
  const pages = ["playtest", "campaigns", "cards", "collection", "forge", "fieldtest", "settings", "rules", "manual", "quickstart", "story", "search", "daily", "replay", "duel", "kata", "personnel", "cases", "jobs", "fundamentals", "review", "save"];
  for (const page of pages) {
    const route = page === "campaigns" ? { page, story: { view: "home" } } : { page };
    const key = routeKey(serializeRoute(route));
    assert.ok(ROUTE_MODULES[key], `${page} -> #${key}`);
  }
  assert.equal(routeKey("#cards/second-printing/DDB-ATK-CORE-001"), "cards");
  assert.equal(routeKey("#/Ladder?x=1"), "ladder");
  assert.equal(routeKey(""), "");
});

test("a route preloads its chunk's static closure, minus what the shell already loads", () => {
  const chunk = (fileName, extra) => ({ type: "chunk", fileName, imports: [], dynamicImports: [], moduleIds: [], viteMetadata: { importedCss: new Set() }, ...extra });
  const bundle = {
    main: chunk("assets/main.js", { isEntry: true, name: "main", imports: ["assets/react.js"], dynamicImports: ["assets/unrelated.js"] }),
    react: chunk("assets/react.js"),
    cards: chunk("assets/card-pages.js", { facadeModuleId: "/repo/app/cards/card-pages.tsx", imports: ["assets/react.js", "assets/cards-db.js"], dynamicImports: ["assets/card-inspector.js"], viteMetadata: { importedCss: new Set(["assets/card-pages.css"]) } }),
    db: chunk("assets/cards-db.js"),
    inspect: chunk("assets/card-inspector.js"),
    unrelated: chunk("assets/unrelated.js"),
  };
  const map = routePreloads(bundle, "/repo");
  assert.deepEqual(map.cards, ["assets/card-pages.css", "assets/card-pages.js", "assets/cards-db.js"]);
  assert.deepEqual(map.collection, map.cards);
  assert.equal(map.forge, undefined);
  const offline = routePreloads(bundle, "/repo", "main", { includeDeferred: true });
  assert.deepEqual(offline.cards, ["assets/card-inspector.js", ...map.cards]);
  const compact = compactMap(map);
  assert.deepEqual(compact.r.cards.map((index) => compact.f[index]), map.cards);
});

test("the inline script adds modulepreload for scripts and preload for styles, and sits before the module script", () => {
  const html = withRoutePreload('<head>\n    <script type="module" src="/b/assets/main.js"></script></head>', { cards: ["assets/x.js", "assets/x.css"] }, "/b/");
  assert.ok(html.indexOf("<script>(function()") < html.indexOf('<script type="module"'));
  const added = [];
  const document = { head: { appendChild: (link) => added.push(link) }, createElement: () => ({}) };
  new Function("location", "document", preloadScript({ cards: ["assets/x.js", "assets/x.css"] }, "/b/"))({ hash: "#cards/DDB-1" }, document);
  assert.deepEqual(added.map(({ rel, as, href }) => ({ rel, as, href })), [{ rel: "modulepreload", as: undefined, href: "/b/assets/x.js" }, { rel: "preload", as: "style", href: "/b/assets/x.css" }]);
  added.length = 0;
  new Function("location", "document", preloadScript({ cards: ["assets/x.js"] }, "/b/"))({ hash: "#home" }, document);
  assert.equal(added.length, 0);
});
