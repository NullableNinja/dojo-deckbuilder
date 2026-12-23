// The mat after Start is a ratchet (scripts/check/check-bundle-budget.mjs, MAT_ROUTE): the build fails when tapping
// Start duel would download more than the recorded size, and says when it shrank.
import assert from "node:assert/strict";
import test from "node:test";
import { checkMat, gzipWithoutHashes as gz, matFiles } from "../../scripts/check/check-bundle-budget.mjs";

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

test("a rebuild that only renames the chunks it imports measures the same", () => {
  const renamed = { ...ASSETS, "match-table-dddddddd.js": ASSETS["match-table-dddddddd.js"].replaceAll("cccccccc", "Zq_9-x2A") };
  const files = matFiles(shell, Object.keys(ASSETS), read);
  const size = checkMat(files, { jsGzip: 0, cssGzip: 0 }, read);
  assert.deepEqual(checkMat(files, size, (file) => renamed[file]).problems, []);
  assert.equal(checkMat(files, size, (file) => renamed[file]).jsGzip, size.jsGzip);
});

test("a build without the mat or Play chunk is a breach, not a pass", () => {
  const assets = Object.keys(ASSETS).filter((file) => !file.startsWith("match-table"));
  assert.equal(checkMat(matFiles(shell, assets, read), { jsGzip: 0, cssGzip: 0 }, read).problems.length, 1);
});
