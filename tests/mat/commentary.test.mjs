// The Commentary Desk: the same events always give the same lines, the right call for each moment, and never
// more than three lines for one batch.
import test from "node:test";
import assert from "node:assert/strict";
import { commentaryFor } from "../../app/mat/commentary.ts";
import script from "../../content/commentary.json" with { type: "json" };

const names = { fighter: (seat) => ["Gramma Uppercut", "Coach Karen"][seat] ?? "A fighter", card: (id) => ({ JAB: "Basic Jab", LOC: "Rain-Slick Alley", CMB: "Swan Song" })[id] ?? "a card", hp: () => 12 };

test("lines are stable for the same events and fill every placeholder", () => {
  const events = [{ type: "attack", attacker: 0, defender: 1, card: "JAB", damage: 4, zone: "High" }];
  const first = commentaryFor(events, 10, names);
  assert.deepEqual(first, commentaryFor(events, 10, names));
  assert.ok(first.length >= 1);
  for (const line of first) assert.doesNotMatch(line.text, /\{\w+\}/);
  assert.equal(first[0].voice, "pbp");
  assert.equal(first[0].key, "hit");
});

test("each moment gets its own call", () => {
  const keyOf = (event) => commentaryFor([event], 3, names)[0]?.key;
  assert.equal(keyOf({ type: "attack", attacker: 0, defender: 1, card: "JAB", damage: 0 }), "block");
  assert.equal(keyOf({ type: "attack", attacker: 0, defender: 1, card: "JAB", damage: 8 }), "hit-big");
  assert.equal(keyOf({ type: "attack", attacker: 1, defender: 0, card: "JAB", damage: 3, reversal: true }), "reversal");
  assert.equal(keyOf({ type: "knockout", player: 1 }), "knockout");
  assert.equal(keyOf({ type: "scene-change", location: "LOC" }), "scene");
  assert.equal(keyOf({ type: "combo-completed", player: 0, combo: "CMB" }), "combo");
  assert.equal(keyOf({ type: "turn-snapshot" }), undefined);
});

test("big moments always get a colour line", () => {
  const lines = commentaryFor([{ type: "knockout", player: 1 }], 0, names);
  assert.deepEqual(lines.map((line) => line.voice), ["pbp", "color"]);
});

test("a busy batch keeps the three most important calls, in the order they happened", () => {
  const events = [
    { type: "purchase", player: 1, card: "JAB" },
    { type: "attack", attacker: 1, defender: 0, card: "JAB", damage: 2 },
    { type: "knockout", player: 0 },
    { type: "victory", player: 1 },
  ];
  const lines = commentaryFor(events, 50, names);
  assert.ok(lines.length <= 3);
  assert.ok(lines.some((line) => line.key === "victory"));
  assert.ok(lines.some((line) => line.key === "knockout"));
  const order = lines.map((line) => Number.parseFloat(line.id));
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
});

test("every line in the script is non-empty and only uses known placeholders", () => {
  const known = new Set(["attacker", "defender", "card", "damage", "zone", "belt", "fighter", "location", "round", "hp", "combo", "boss", "cards"]);
  for (const [key, voices] of Object.entries(script.lines)) {
    assert.ok(voices.pbp?.length, `${key} needs play-by-play lines`);
    for (const line of [...voices.pbp, ...(voices.color ?? [])]) {
      assert.ok(line.trim().length > 0);
      for (const [, placeholder] of line.matchAll(/\{(\w+)\}/g)) assert.ok(known.has(placeholder), `${key}: unknown {${placeholder}}`);
    }
  }
});
