// The #play setup helpers: fighter powers split by Belt, and saved teams.
import test from "node:test";
import assert from "node:assert/strict";
import { fighterPowers } from "../../app/mat/fighter-abilities.ts";
import { addSavedTeam, removeSavedTeam, sanitizeSavedTeams, MAX_SAVED_TEAMS } from "../../app/play/saved-teams.ts";
import catalog from "../../app/data/cards.json" with { type: "json" };

test("fighter powers split into White and Green abilities", () => {
  const powers = fighterPowers("White — Out of Focus: Once per round, lose 1 Speed. Green — Smudged Counterform: The first time each round, draw 1 card.");
  assert.deepEqual(powers.map((power) => [power.belt, power.name]), [["White", "Out of Focus"], ["Green", "Smudged Counterform"]]);
  assert.equal(powers[0].text, "Once per round, lose 1 Speed.");
  assert.deepEqual(fighterPowers("Once per round, draw a card."), [{ belt: null, name: null, text: "Once per round, draw a card." }]);
  assert.deepEqual(fighterPowers(""), []);
});

test("every catalog fighter's ability text survives the split", () => {
  for (const card of catalog.cards.filter((entry) => entry.cardType === "Character")) {
    const powers = fighterPowers(card.rulesText);
    assert.ok(powers.length >= 1, card.name);
    assert.ok(powers.every((power) => power.text.length > 0), `${card.name} has an empty power`);
  }
});

test("saved teams: three distinct fighters, de-duplicated, newest first, capped", () => {
  let list = addSavedTeam([], ["a", "b", "c"], "Alpha", "t1");
  list = addSavedTeam(list, ["d", "e", "f"], "Delta", "t2");
  assert.deepEqual(list.map((team) => team.id), ["t2", "t1"]);
  list = addSavedTeam(list, ["a", "b", "c"], "Alpha again", "t3");
  assert.deepEqual(list.map((team) => team.name), ["Alpha again", "Delta"], "the same three replace their earlier save");
  assert.equal(addSavedTeam(list, ["a", "a", "b"], "Bad").length, 2, "a team needs three different fighters");
  assert.deepEqual(removeSavedTeam(list, "t2").map((team) => team.id), ["t3"]);
  let many = [];
  for (let index = 0; index < MAX_SAVED_TEAMS + 3; index += 1) many = addSavedTeam(many, [`x${index}`, `y${index}`, `z${index}`], `T${index}`, `id${index}`);
  assert.equal(many.length, MAX_SAVED_TEAMS);
  assert.deepEqual(sanitizeSavedTeams([{ id: "ok", name: "Ok", fighters: ["a", "b", "c"] }, { id: 3 }, null, "x"]).map((team) => team.id), ["ok"]);
});
