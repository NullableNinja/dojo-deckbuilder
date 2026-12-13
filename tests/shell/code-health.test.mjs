// The code health ratchet's own measurements (scripts/check/code-health.mjs): the lexer, long functions, silent catches,
// imports and cycles, on small hand-written sources.
import test from "node:test";
import assert from "node:assert/strict";
import {
  blankNonCode, importCycles, longFunctions, regressions, relativeImports, silentCatches, FUNCTION_LINE_LIMIT,
} from "../../scripts/check/code-health.mjs";

function analyse(source) {
  const code = blankNonCode(source);
  const braces = new Map();
  const open = [];
  for (let index = 0; index < code.length; index += 1) {
    if (code[index] === "{") open.push(index);
    else if (code[index] === "}") braces.set(open.pop(), index);
  }
  const lineOf = (offset) => source.slice(0, offset).split("\n").length;
  return { code, braces, lineOf };
}

test("the lexer blanks strings, comments, templates and regexes but keeps every offset", () => {
  const source = "const a = \"{\"; // }\nconst b = `x${ {c: 1}.c }y{`; const r = /\\{/g;\n/* { */";
  const code = blankNonCode(source);
  assert.equal(code.length, source.length);
  assert.equal(code.split("\n").length, source.split("\n").length);
  // Left: the `${ ... }` pair and the object literal inside it, which are code.
  assert.equal([...code].filter((char) => char === "{").length, 2);
  assert.equal([...code].filter((char) => char === "}").length, 2);
  assert.ok(code.includes("` ${ {c: 1}.c }  `"), "template text is blanked, its ${} code is kept");
});

test("JSX prose is not mistaken for a string, a comment or a regex", () => {
  const source = "const x = <p>Don't {a}/{b} stop // here</p>;\nfunction f() { return 1; }";
  const code = blankNonCode(source);
  assert.equal([...code].filter((char) => char === "{").length, 3);
  assert.equal([...code].filter((char) => char === "}").length, 3);
});

test("long functions are block-bodied functions over the limit; control blocks are not functions", () => {
  const body = Array.from({ length: FUNCTION_LINE_LIMIT }, (_, index) => `  step(${index});`).join("\n");
  const source = `function long(a: number): number {\n${body}\n}\nconst arrow = () => {\n${body}\n};\nif (x) {\n${body}\n}\nfunction short() { return 1; }`;
  const { code, braces, lineOf } = analyse(source);
  assert.deepEqual(longFunctions(code, braces, lineOf).map(({ name }) => name), ["long", "arrow"]);
});

test("a catch that rethrows, logs or uses its error is not silent; one that swallows it is", () => {
  const source = [
    "try { a(); } catch { }",
    "try { a(); } catch (error) { console.warn(error); }",
    "try { a(); } catch (error) { return fallback(error); }",
    "try { a(); } catch (e) { return null; }",
    "promise.catch(() => undefined);",
    "promise.catch((error) => { throw error; });",
  ].join("\n");
  const { code, braces, lineOf } = analyse(source);
  assert.deepEqual(silentCatches(code, braces, lineOf).map(({ line, kind }) => `${kind}@${line}`), ["catch@1", "catch@4", ".catch@5"]);
});

test("imports: type-only imports do not load a module; dynamic imports are not part of a cycle", () => {
  const source = "import type { A } from \"./a.ts\";\nimport { type B } from \"./b.ts\";\nimport { c } from \"./c.ts\";\nexport * from \"./d.ts\";\nimport(\"./e.ts\");\nimport \"./f.css\";\nimport React from \"react\";";
  const found = relativeImports(source, blankNonCode(source));
  assert.deepEqual(found, [
    { specifier: "./a.ts", runtime: false },
    { specifier: "./b.ts", runtime: false },
    { specifier: "./c.ts", runtime: true },
    { specifier: "./d.ts", runtime: true },
    { specifier: "./f.css", runtime: true },
    { specifier: "./e.ts", runtime: false },
  ]);
});

test("cycles are the strongly connected groups of the import graph", () => {
  const graph = new Map([["a", new Set(["b"])], ["b", new Set(["a", "c"])], ["c", new Set()], ["d", new Set(["d"])]]);
  assert.deepEqual(importCycles(graph), [["a", "b"], ["d"]]);
});

test("the ratchet fails only on numbers that rose", () => {
  assert.deepEqual(regressions({ longFunctions: 5, silentCatches: 3 }, { longFunctions: 4, silentCatches: 4 }), [
    { metric: "silentCatches", baseline: 3, now: 4 },
  ]);
});

test("Merit grants outside the reward door are counted in app code, never in the career module", async () => {
  const { meritGrants } = await import("../../scripts/check/code-health.mjs");
  const code = blankNonCode("careerStore.recordMatch(receipt);\nstore.grantRewards({});\ncareerStore.fileResult(receipt);\n// careerStore.recordMatch(x)\n");
  assert.equal(meritGrants("app/today/new-page.tsx", code), 2);
  assert.equal(meritGrants("app/career/career.ts", code), 0, "the reward door itself may call the payers");
  assert.equal(meritGrants("engine/economy/wallet.mjs", code), 0, "the engine is not app code");
});

test("play-on loops outside engine/bout/ are counted in app and script code, never at the runtime's doors", async () => {
  const { playOnLoops } = await import("../../scripts/check/code-health.mjs");
  const runs = blankNonCode("session.runToEnd(3000);\n// session.runToEnd()\n");
  const stepped = blankNonCode("while (!game.winner) { game.advanceAutomaticEvents(); game.applyAction(game.defaultAction(legal)); }\n");
  const reading = blankNonCode("game.advanceAutomaticEvents();\nconst legal = game.getLegalActions();\n");
  assert.equal(playOnLoops("scripts/measure/new-measure.mjs", runs), 1);
  assert.equal(playOnLoops("app/today/new-page.tsx", stepped), 1, "a hand-written play loop");
  assert.equal(playOnLoops("app/replay/new-reader.ts", reading), 0, "settling the table to read it is not a loop");
  assert.equal(playOnLoops("app/mat/play-out.ts", runs), 0, "the app's headless runner is a door");
  assert.equal(playOnLoops("app/mat/auto-battle-controls.ts", runs), 0, "the mat's Skip to result is a door");
  assert.equal(playOnLoops("engine/bout/play-out.mjs", runs), 0, "the runtime itself");
  assert.equal(playOnLoops("tests/engine/new.test.mjs", stepped), 0, "tests drive the engine on purpose");
});
