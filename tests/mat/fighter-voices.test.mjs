// Fighter voices: every fighter has their lines, rivalries name real fighters, and lines are stable per seed.
import test from "node:test";
import assert from "node:assert/strict";
import { allRivalries, allVoices, faceOff, rivalryFor, voiceLine } from "../../app/mat/fighter-voices.ts";
import cards from "../../content/cards.json" with { type: "json" };

const fighters = (cards.cards ?? cards).filter((card) => card.cardType === "Character");

test("every fighter has two taunts, two victory lines and a defeat line", () => {
  const voices = allVoices();
  for (const fighter of fighters) {
    const voice = voices[fighter.catalogId];
    assert.ok(voice, `${fighter.name} has no voice`);
    assert.equal(voice.name, fighter.name);
    assert.ok(voice.taunt.length >= 2 && voice.win.length >= 2 && voice.lose.length >= 1, fighter.name);
  }
});

test("rivalries are between two real, different fighters", () => {
  const ids = new Set(fighters.map((fighter) => fighter.catalogId));
  for (const rivalry of allRivalries()) {
    assert.ok(ids.has(rivalry.fighters[0]) && ids.has(rivalry.fighters[1]) && rivalry.fighters[0] !== rivalry.fighters[1], rivalry.id);
    assert.equal(rivalry.lines.length, 2);
  }
});

test("a rivalry speaks in order whichever side each fighter stands on", () => {
  const joe = "DDB-CHR-CORE-017"; const kwon = "DDB-CHR-CORE-008";
  assert.equal(rivalryFor(kwon, joe)?.id, "clean-floors");
  const a = faceOff(joe, kwon, 1); const b = faceOff(kwon, joe, 1);
  assert.equal(a.left, b.right);
  assert.match(a.left, /Kwon/);
});

test("lines are stable for a seed", () => {
  assert.equal(voiceLine("DDB-CHR-CORE-014", "win", 9), voiceLine("DDB-CHR-CORE-014", "win", 9));
  assert.equal(voiceLine("nobody", "win", 1), null);
});
