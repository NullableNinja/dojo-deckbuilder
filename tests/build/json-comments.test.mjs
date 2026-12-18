// `$comment` keys in content JSON (scripts/lib/json-comments.mjs): stripped at every depth, and only from the project's
// own JSON files.
import assert from "node:assert/strict";
import { test } from "node:test";
import { isContentJson, stripJsonComments, withoutComments } from "../../scripts/lib/json-comments.mjs";

test("withoutComments drops $comment keys at every depth and keeps everything else", () => {
  const source = { $comment: "top", title: "Board", tiers: { $comment: "inner", routine: { fee: 3 } }, list: [{ $comment: "item", id: "a" }, 2, null, "x"] };
  assert.deepEqual(withoutComments(source), { title: "Board", tiers: { routine: { fee: 3 } }, list: [{ id: "a" }, 2, null, "x"] });
  assert.equal(source.$comment, "top", "the input is not changed");
});

test("withoutComments keeps a string value that merely mentions $comment, and a $comment that is data", () => {
  assert.deepEqual(withoutComments({ note: "$comment" }), { note: "$comment" });
  const schema = { properties: { $comment: { type: "string" } } };
  assert.deepEqual(withoutComments(schema), schema);
});

test("stripJsonComments leaves a file without comments untouched and strips one with them", () => {
  assert.equal(stripJsonComments('{"a":1}'), null);
  assert.deepEqual(JSON.parse(stripJsonComments('{"$comment":"x","a":[{"$comment":"y","b":2}]}')), { a: [{ b: 2 }] });
});

test("isContentJson takes the project's JSON files only", () => {
  assert.equal(isContentJson("/repo/content/packs.json"), true);
  assert.equal(isContentJson("/repo/content/packs.json?import"), true);
  assert.equal(isContentJson("/repo/node_modules/pkg/data.json"), false);
  assert.equal(isContentJson("\0virtual:saga-cards"), false);
  assert.equal(isContentJson("/repo/app/story/story-assets.ts"), false);
});

test("every content file still parses and loses only its comments", async () => {
  const { readdirSync, readFileSync, statSync } = await import("node:fs");
  const { join } = await import("node:path");
  const walk = (dir) => readdirSync(dir).flatMap((name) => { const path = join(dir, name); return statSync(path).isDirectory() ? walk(path) : path.endsWith(".json") ? [path] : []; });
  const count = (value) => Array.isArray(value) ? value.reduce((sum, item) => sum + count(item), 0) : value && typeof value === "object" ? Object.entries(value).reduce((sum, [key, item]) => sum + (key === "$comment" && typeof item === "string" ? 0 : 1) + count(item), 0) : 0;
  for (const file of walk("content")) {
    const text = readFileSync(file, "utf8");
    const stripped = stripJsonComments(text);
    if (stripped === null) continue;
    assert.equal(count(JSON.parse(stripped)), count(JSON.parse(text)), `${file} keeps every key but its comments`);
  }
});
