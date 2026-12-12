// The equivalence digests play on the fixture roster (decision 368): every roster an app runner or the engine fixture
// deals from is the base 41 fighters, in catalog order, so a fighter dropped into content/additions/ never moves a
// recorded digest. (A dropped-in fighter is appended to the generated data; the pin splices it back out.)
import "./base-roster-pin.mjs"; // first: pins the roster before any app module copies it
import assert from "node:assert/strict";
import test from "node:test";
import cards from "../../app/data/cards.json" with { type: "json" };
import { FIGHTER_CARDS } from "../../app/cards/card-index.ts";
import { clashData } from "../../app/mat/clash-engine.ts";
import { FIGHTERS } from "../../app/ladder/run-kit.ts";
import { BASE_ROSTER, pinCards } from "../fixtures/base-roster.mjs";
import { fighters } from "../fixtures/game.mjs";

const characters = (list) => list.filter((card) => card.cardType === "Character").map((card) => card.catalogId);

test("equivalence: every roster the digests deal from is the base roster", () => {
  assert.deepEqual(characters(cards.cards), BASE_ROSTER, "app/data/cards.json (forge-sparring, run-kit)");
  assert.deepEqual(FIGHTER_CARDS.map((card) => card.catalogId), BASE_ROSTER, "card-index FIGHTER_CARDS (job-dispatch, quarterly-review)");
  assert.deepEqual(characters(clashData().cards), BASE_ROSTER, "clashData (away)");
  assert.deepEqual(FIGHTERS, BASE_ROSTER, "run-kit FIGHTERS (ladder)");
  assert.deepEqual(fighters.map((card) => card.catalogId), BASE_ROSTER, "tests/fixtures/game.mjs (engine-quick-duel)");
});

test("equivalence: a dropped-in fighter is pinned out of the roster, every other card kept", () => {
  const parry = cards.cards.find((card) => card.catalogId === "DDB-CHR-CORE-001");
  const grown = [...cards.cards, { ...parry, catalogId: "DDB-CHR-CORE-099", name: "Temp Examiner" }];
  assert.deepEqual(pinCards(grown), cards.cards);
});
