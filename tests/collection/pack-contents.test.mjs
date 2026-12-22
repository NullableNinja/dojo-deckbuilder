// "What's in this pack" (app/collection/pack-contents.ts): a booster's promises in plain words, read from the rules that
// deal it, and held to what the dealer really does (engine/economy/packs.mjs openBooster) pack after pack.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import packsJson from "../../content/packs.json" with { type: "json" };
import { createEconomy } from "../../engine/economy/collection.mjs";
import { loadEconomyInputs } from "../../scripts/lib/economy-inputs.mjs";
import { foilChance, packContentsLines, sealedPackLines } from "../../app/collection/pack-contents.ts";

const { packs, cards, options } = loadEconomyInputs();
const economy = createEconomy(packs, cards, null, options);
const TICKET = "booster-ticket";
const RULES = packsJson.boosterRules;
const foilWords = `${Math.round(RULES.foil.chance * 1000) / 10}%`;

test("the next pack, in the rules' own numbers: its size, new cards only, and the foil chance", () => {
  const line = packContentsLines({ id: "iron-wall-second-printing", owned: 10, total: 62, complete: false, cardsPerPack: RULES.cardsPerPack });
  assert.deepEqual(line, [`${RULES.cardsPerPack} cards, every one a card you don't own yet, each equally likely from the 52 left.`, `Each card has a ${foilWords} chance to come foil, unless you already hold its foil.`]);
});

test("the last pack holds exactly what is left, and a finished series promises nothing", () => {
  assert.match(packContentsLines({ id: "iron-wall-second-printing", owned: 59, total: 62, complete: false, cardsPerPack: 5 })[0], /^The last 3 cards you don't own from this series: exactly what is left\.$/);
  assert.match(packContentsLines({ id: "iron-wall-second-printing", owned: 61, total: 62, complete: false, cardsPerPack: 5 })[0], /^The last 1 card /);
  assert.equal(packContentsLines({ id: "iron-wall-second-printing", owned: 62, total: 62, complete: true, cardsPerPack: 5 }), null);
});

test("a series' own rule wins, and only boosters these rules deal get a sealed line", () => {
  const own = JSON.parse(readFileSync(new URL("../../content/editions/second-printing/series.json", import.meta.url), "utf8")).series.find((series) => series.boosterRules?.foil);
  assert.equal(foilChance(own.id), own.boosterRules.foil.chance);
  assert.deepEqual(sealedPackLines(own.id), ["Every card inside is one you didn't own.", `Each card had a ${foilWords} chance to come foil, unless you already held its foil.`]);
  assert.equal(sealedPackLines("lost-and-found"), null);
});

test("no number is typed into the words: they all come from content", () => {
  const source = readFileSync(new URL("../../app/collection/pack-contents.ts", import.meta.url), "utf8");
  assert.doesNotMatch(source, /\b[25] cards?\b|0\.02|2%/);
});

test("every pack the dealer opens keeps the line's promise: the count it names, and only cards the career did not own", () => {
  let state = economy.newCareer({ profileId: "pack-contents", createdAt: "2026-12-22T09:00:00Z", rngSeed: 11 });
  const series = economy.seriesStatus(state).find((entry) => entry.unlocked && entry.edition === "second-printing");
  for (let opened = 0; opened < 20; opened += 1) {
    const before = economy.seriesStatus(state).find((entry) => entry.id === series.id);
    if (before.complete) break;
    const promised = Number(/^(?:The last )?(\d+) cards?/.exec(packContentsLines(before)[0])[1]);
    const owned = economy.ownedCards(state);
    const result = economy.openBooster({ ...state, wallet: { ...state.wallet, [TICKET]: 1 } }, series.id);
    assert.equal(result.error, null);
    assert.equal(result.cards.length, promised, `pack ${opened + 1} holds what the line said`);
    for (const card of result.cards) assert.ok(!owned.has(card), `${card} was not owned`);
    state = result.state;
  }
  assert.ok(economy.seriesStatus(state).find((entry) => entry.id === series.id).complete, "opened to the last pack");
});

test("a card already held in foil is rolled but never comes foil again, as the foil line's 'unless' says", () => {
  const ticketed = (state) => ({ ...state, wallet: { ...state.wallet, [TICKET]: 1 } });
  let found = null;
  for (let seed = 1; seed <= 400 && !found; seed += 1) {
    const state = economy.newCareer({ profileId: "pack-contents-foil", createdAt: "2026-12-22T09:00:00Z", rngSeed: seed });
    const series = economy.seriesStatus(state).find((entry) => entry.unlocked && entry.edition === "second-printing");
    const plain = economy.openBooster(ticketed(state), series.id);
    if (plain.foils.length) found = { state, series, plain };
  }
  assert.ok(found, "some seed deals a foil");
  const { state, series, plain } = found;
  assert.match(packContentsLines(economy.seriesStatus(state).find((entry) => entry.id === series.id))[1], /unless you already hold its foil\.$/);
  const heldFoils = { ...state, foils: [...(state.foils ?? []), ...plain.foils] };
  const held = economy.openBooster(ticketed(heldFoils), series.id);
  assert.deepEqual(held.cards, plain.cards, "the same cards are dealt");
  assert.deepEqual(held.foils, [], "but none of the held foils comes foil again");
});
