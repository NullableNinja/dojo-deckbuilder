// The build's Card Inspector guard (scripts/check/verify-card-inspector-bundle.mjs): every chunk that lazy-loads the
// Card Inspector must point at a chunk that exports it (else React error #306 on Quick Duel and the Card Library), and a
// build with no such loader at all must fail rather than pass with nothing checked.
import test from "node:test";
import assert from "node:assert/strict";
import { certifyCardInspector } from "../../scripts/check/verify-card-inspector-bundle.mjs";

const loader = (target) => `const x=()=>import(\`./${target}\`).then(e=>({default:e.CardInspector}));`;
const exporter = "function a(){}export{a as CardInspector,b as other};";

test("every lazy loader is checked against the chunk it loads", () => {
  const verified = certifyCardInspector([
    { name: "match-table-1.js", source: loader("card-inspector-1.js") },
    { name: "printing-page-1.js", source: loader("card-inspector-1.js") },
    { name: "card-inspector-1.js", source: exporter },
  ]);
  assert.deepEqual(verified, ["match-table-1.js -> card-inspector-1.js", "printing-page-1.js -> card-inspector-1.js"]);
});

test("a build with no Card Inspector loader fails instead of passing with nothing checked", () => {
  assert.throws(() => certifyCardInspector([{ name: "play-setup-1.js", source: "export{}" }]), /no chunk lazy-loads the Card Inspector/);
});

test("a loader whose target does not export CardInspector fails", () => {
  assert.throws(() => certifyCardInspector([
    { name: "match-table-1.js", source: loader("card-inspector-1.js") },
    { name: "card-inspector-1.js", source: "export{a as Something};" },
  ]), /match-table-1\.js resolves CardInspector from card-inspector-1\.js, which does not export it/);
});

test("a loader whose target chunk is missing fails", () => {
  assert.throws(() => certifyCardInspector([{ name: "match-table-1.js", source: loader("gone.js") }]), /gone\.js, which is not in the build/);
});

test("a chunk that names CardInspector in a loader shape the guard cannot read fails", () => {
  assert.throws(() => certifyCardInspector([
    { name: "match-table-1.js", source: loader("card-inspector-1.js") },
    { name: "card-inspector-1.js", source: exporter },
    { name: "odd-1.js", source: "import('./card-inspector-1.js').then((m) => ({ default: m.CardInspector }))" },
  ]), /odd-1\.js mentions CardInspector but no loader the guard can read/);
});
