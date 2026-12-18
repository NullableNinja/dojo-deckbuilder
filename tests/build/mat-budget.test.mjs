// The mat after Start is a ratchet (scripts/check/check-bundle-budget.mjs, MAT_ROUTE): the build fails when tapping
// Start duel would download more than the recorded size, and says when it shrank.
import assert from "node:assert/strict";
import { gzipSync } from "node:zlib";
import test from "node:test";
import { checkMat, matFiles, withoutHashes } from "../../scripts/check/check-bundle-budget.mjs";

const gz = (text) => gzipSync(withoutHashes(text), { level: 9 }).length;
const ASSETS = {
  "index-aaaaaaaa.js": "export const shell = 1;",
  "play-setup-bbbbbbbb.js": 'import "./shared-cccccccc.js"; export const play = 1;',
  "shared-cccccccc.js": "export const shared = 1;",
  "match-table-dddddddd.js": 'import "./shared-cccccccc.js"; import "./mat-only-eeeeeeee.js"; export const mat = 1;',
  "mat-only-eeeeeeee.js": "export const matOnly = 'x'.repeat(40);",
  "match-table-dddddddd.css": ".mat { color: red; }",
};
const read = (file) => ASSETS[file];
const shell = { js: ["index-aaaaaaaa.js"], css: [] };

test("the mat is what Start duel adds after the shell and the Play setup", () => {
  const files = matFiles(shell, Object.keys(ASSETS), read);
  assert.deepEqual(files.js, ["mat-only-eeeeeeee.js", "match-table-dddddddd.js"], "the chunk Play already loaded is not counted");
  assert.deepEqual(files.css, ["match-table-dddddddd.css"]);
});

test("a mat that grows past its record fails; the same or smaller passes, and a smaller one says so", () => {
  const files = matFiles(shell, Object.keys(ASSETS), read);
  const size = { jsGzip: gz(ASSETS["mat-only-eeeeeeee.js"]) + gz(ASSETS["match-table-dddddddd.js"]), cssGzip: gz(ASSETS["match-table-dddddddd.css"]) };
  assert.deepEqual(checkMat(files, size, read).problems, []);
  assert.equal(checkMat(files, size, read).improved, false);
  assert.equal(checkMat(files, { ...size, jsGzip: size.jsGzip - 1 }, read).problems.length, 1, "one byte over the record fails");
  assert.equal(checkMat(files, { ...size, jsGzip: size.jsGzip + 100 }, read).improved, true);
});

test("a build without the mat or Play chunk is a breach, not a pass", () => {
  const assets = Object.keys(ASSETS).filter((file) => !file.startsWith("match-table"));
  assert.equal(checkMat(matFiles(shell, assets, read), { jsGzip: 0, cssGzip: 0 }, read).problems.length, 1);
});

test("renaming a hashed asset leaves the measured mat unchanged; a real 1 KB addition still fails", () => {
  const files = matFiles(shell, Object.keys(ASSETS), read);
  const record = checkMat(files, { jsGzip: Infinity, cssGzip: Infinity }, read);
  // Every chunk that names the shared chunk now names it by a new hash, as after an edit to that one file.
  const renamed = (file) => read(file).replaceAll("shared-cccccccc.js", "shared-Zq9_x-4K.js").replaceAll("mat-only-eeeeeeee.js", "mat-only-B7zTvycu.js");
  const after = checkMat(files, { jsGzip: record.jsGzip, cssGzip: record.cssGzip }, renamed);
  assert.deepEqual([after.jsGzip, after.cssGzip, after.problems], [record.jsGzip, record.cssGzip, []]);
  // 1 KB of real code that gzip can't squeeze (a different word per line).
  const grown = (file) => file === "mat-only-eeeeeeee.js" ? `${read(file)}\n${Array.from({ length: 160 }, (_, at) => `export const k${at} = "${(at * 7919).toString(36)}${(at * 104729).toString(36)}";`).join("\n")}` : read(file);
  const breach = checkMat(files, { jsGzip: record.jsGzip, cssGzip: record.cssGzip }, grown);
  assert.ok(breach.jsGzip - record.jsGzip >= 1024, `the addition is real bytes (${breach.jsGzip - record.jsGzip} B)`);
  assert.equal(breach.problems.length, 1, "and still fails");
});

test("only hashed asset names are normalised, never other text", () => {
  assert.equal(withoutHashes('import "./card-face-B7zTvycu.js"; url(/a/frame-YejCHCNv.webp)'), 'import "./card-face-hashhash.js"; url(/a/frame-hashhash.webp)');
  assert.equal(withoutHashes('const label = "first-exchange"; const file = "notes.js";'), 'const label = "first-exchange"; const file = "notes.js";');
});
