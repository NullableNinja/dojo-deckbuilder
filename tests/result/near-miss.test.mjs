// The near-miss line on a narrow loss (app/result/near-miss.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { nearMissLine, NEAR_MISS_HP } from "../../app/result/near-miss.ts";

test("a loss within a few HP says how close it was, with the real gap", () => {
  const line = nearMissLine(2, "bout-1");
  assert.match(line, /So close/);
  assert.match(line, /\b2 HP/);
  assert.equal(nearMissLine(2, "bout-1"), line);
});

test("only a narrow loss qualifies", () => {
  assert.equal(nearMissLine(undefined, "x"), null);
  assert.equal(nearMissLine(0, "x"), null);
  assert.equal(nearMissLine(NEAR_MISS_HP + 1, "x"), null);
  assert.ok(nearMissLine(NEAR_MISS_HP, "x"));
});
