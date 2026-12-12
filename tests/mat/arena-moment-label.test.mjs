// The floating numbers on a fighter's card (app/mat/arena-card-fx.tsx) come from engine events, and some events carry no
// amount (the Second Printing's Rush Order draw, for one). A label never shows "undefined" or "NaN": with no amount it
// keeps its words, or shows nothing.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { momentLabel } from "../../app/mat/arena-moment-label.ts";

test("a moment label shows the event's amount, and only its words when the event has none", () => {
  assert.equal(momentLabel("+", 2, "CARD", "EXTRA CARD"), "+2 CARD");
  assert.equal(momentLabel("+", undefined, "CARD", "EXTRA CARD"), "EXTRA CARD", "Rush Order's draw event carries no amount");
  assert.equal(momentLabel("−", 3), "−3");
  for (const missing of [undefined, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.equal(momentLabel("−", missing), null, "a bare sign is not shown");
    assert.equal(momentLabel("", missing, "BLOCKED"), "BLOCKED");
  }
});

test("every number on the card goes through momentLabel, so none can read undefined", () => {
  const source = readFileSync(new URL("../../app/mat/arena-card-fx.tsx", import.meta.url), "utf8");
  const moments = source.slice(source.indexOf("function Moment("), source.indexOf("// ---- Putting it together"));
  assert.doesNotMatch(moments, /\$\{amount\}|\{amount\}/, "no raw amount in a label");
});
