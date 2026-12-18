// The streak merge's properties (tests/fixtures/streak-careers.mjs assertMergeProperties) over 5,000 diverged pairs of
// one career, some saved before stamps. The fast tier checks 200 (tests/career/streak-sync.test.mjs); this is the full run.
import test from "node:test";
import { assertMergeProperties } from "../fixtures/streak-careers.mjs";

test("over 5,000 diverged pairs the streak merge is commutative, idempotent and absorbing, one whole copy's, never above both", () => {
  assertMergeProperties(5000, 7);
});
