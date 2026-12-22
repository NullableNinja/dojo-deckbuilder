// The Second Printing card trial (engine/card-trials.mjs) split into shards, so the slow tier can play them as separate
// test files side by side: one file played all of them on one core and was the slow tier's long pole. Every wired card
// is in exactly one shard (by its index in the support list), so together the shards are the whole trial.
import { readFileSync } from "node:fs";
import { loadGameData } from "../../engine/rules-loader.mjs";
import { createSecondPrintingData, SecondPrintingGame } from "../../engine/game.mjs";
import { trialCard } from "../../engine/card-trials.mjs";
import { baseRosterData } from "../fixtures/base-roster.mjs";

export const TRIAL_SHARDS = 3;

const read = (file) => JSON.parse(readFileSync(new URL(`../../content/editions/second-printing/${file}`, import.meta.url), "utf8"));
const pack = { cards: read("cards.json").cards, programs: read("effects.json").programs, statuses: read("statuses.json") };
// The fixture roster (the base 41): the seed-picked trials never move when a fighter is dropped in.
const base = baseRosterData(await loadGameData());
const data = createSecondPrintingData(base, pack);
const fighters = base.cards.filter((card) => card.cardType === "Character");
const createGame = (seed) => new SecondPrintingGame(data, { seed, characters: [fighters[seed % fighters.length], fighters[(seed * 7 + 3) % fighters.length]] });

/** Every Second Printing card the engine runs, in the support list's order. */
export const wiredCards = () => data.secondPrinting.support.filter((entry) => entry.runs);

/** The wired cards in one shard (1-based): every TRIAL_SHARDS-th card, starting at the shard's own index. */
export const shardCards = (shard) => wiredCards().filter((_, index) => index % TRIAL_SHARDS === shard - 1);

/** Trial each card in the shard and describe every one that did not pass. */
export function shardFailures(shard) {
  return shardCards(shard)
    .map((entry) => trialCard(createGame, data.byId.get(entry.catalogId)))
    .filter((result) => result.verdict !== "pass")
    .map((result) => `${result.catalogId} ${result.name}: ${result.verdict} ${result.reason}`);
}
