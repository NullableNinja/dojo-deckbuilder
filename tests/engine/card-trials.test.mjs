// Every Second Printing card the engine runs must pass its trial: played in seeded full matches that finish legally
// (engine/card-trials.mjs; the full report is `npm run cards:trial`, content/editions/second-printing/TRIALS.md).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadGameData } from "../../engine/rules-loader.mjs";
import { createSecondPrintingData, SecondPrintingGame, timingWindows } from "../../engine/game.mjs";
import { trialCard } from "../../engine/card-trials.mjs";
import { baseRosterData } from "../fixtures/base-roster.mjs";

const read = (file) => JSON.parse(readFileSync(new URL(`../../content/editions/second-printing/${file}`, import.meta.url), "utf8"));
const pack = { cards: read("cards.json").cards, programs: read("effects.json").programs, statuses: read("statuses.json") };
// The fixture roster (the base 41): the seed-picked trials never move when a fighter is dropped in.
const base = baseRosterData(await loadGameData());
const data = createSecondPrintingData(base, pack);
const fighters = base.cards.filter((card) => card.cardType === "Character");
const createGame = (seed) => new SecondPrintingGame(data, { seed, characters: [fighters[seed % fighters.length], fighters[(seed * 7 + 3) % fighters.length]] });

test("a Second Printing card's printed timing opens the windows it names", () => {
  assert.deepEqual(timingWindows("Yell"), ["Yell"]);
  assert.deepEqual(timingWindows("Ascend"), ["Ascend"]);
  assert.deepEqual(timingWindows("Yell or Reaction to a strike targeting your fighter"), ["Yell", "incoming-attack"]);
  assert.deepEqual(timingWindows("Anytime"), ["Yell", "Ascend", "incoming-attack"]);
});

test("every Second Printing card that runs is played in real matches that finish legally", () => {
  const wired = data.secondPrinting.support.filter((entry) => entry.runs);
  assert.ok(wired.length >= 43, `${wired.length} wired cards`);
  const failing = wired.map((entry) => trialCard(createGame, data.byId.get(entry.catalogId))).filter((result) => result.verdict !== "pass");
  assert.deepEqual(failing.map((result) => `${result.catalogId} ${result.name}: ${result.verdict} ${result.reason}`), []);
});
