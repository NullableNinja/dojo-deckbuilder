// The #play setup helpers: fighter powers split by Belt, and saved teams.
import test from "node:test";
import assert from "node:assert/strict";
import { fighterPowers } from "../../app/mat/fighter-abilities.ts";
import { addSavedTeam, removeSavedTeam, sanitizeSavedTeams, MAX_SAVED_TEAMS } from "../../app/play/saved-teams.ts";
import catalog from "../../app/data/cards.json" with { type: "json" };
import { readFileSync } from "node:fs";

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

// LP-6: the top bar names the format being set up, not the page's "Quick Duel".
test("the top bar is titled by format", async () => {
  const { formatTitle } = await import("../../app/play/play-formats.ts");
  assert.equal(formatTitle("tag-team"), "Tag Team");
  assert.equal(formatTitle("boss-blitz"), "Boss Blitz");
  assert.equal(formatTitle("quick-duel"), "Quick Duel");
  const top = readFileSync(new URL("../../app/shell/shell-top.tsx", import.meta.url), "utf8");
  assert.match(top, /route\.page === "playtest" && route\.format \? formatTitle\(route\.format\)/);
});

// LP-6: in a team format the picked team comes first, then the search, then the grid; saved teams follow the grid.
test("team formats show the picked slots first and the grid after the search", () => {
  const step = readFileSync(new URL("../../app/play/play-setup-fighter-step.tsx", import.meta.url), "utf8");
  const at = (needle) => { const index = step.indexOf(needle, step.indexOf("export function FighterStep")); assert.ok(index > 0, needle); return index; };
  assert.ok(at("<TeamSlots") < at('className="play-search"'), "slots before the search");
  assert.ok(at('className="play-search"') < at('className="play-roster__grid"'), "the grid after the search");
  assert.ok(at('className="play-roster__grid"') < at("props.savedTeams"), "saved teams after the grid");
});

// The house rules are an append-only registry after the canonical ones, each id once.
test("house rules: canonical first, ids unique", async () => {
  const { HOUSE_RULES } = await import("../../app/play/house-rules.ts");
  const rules = (await import("../../app/data/rules.json", { with: { type: "json" } })).default;
  assert.deepEqual(HOUSE_RULES.slice(0, rules.houseRules.length).map((rule) => rule.id), rules.houseRules.map((rule) => rule.id));
  assert.equal(new Set(HOUSE_RULES.map((rule) => rule.id)).size, HOUSE_RULES.length);
});

test("combat names are shared across formats, with named events taking precedence", async () => {
  const { matchLabel } = await import("../../app/result/match-events.ts");
  assert.equal(matchLabel("quick-duel"), "Quick Duel");
  assert.equal(matchLabel("standard-clash"), "Free-for-All");
  assert.equal(matchLabel("tag-team"), "Tag Team");
  assert.equal(matchLabel("dojo-drama"), "Boss Blitz");
  assert.equal(matchLabel("dojo-drama", "case"), "Boss Blitz Cases", "the mode is Boss Blitz everywhere (docs/bosses-v3.md §11)");
  assert.equal(matchLabel("dojo-drama", "boss-preview"), "Boss preview");
});
