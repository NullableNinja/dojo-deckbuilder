// The mat names and shows cards from the session's printing (docs/second-printing-bosses-plan.md, step 3e). The Second
// Printing reuses First Printing catalog IDs for different cards, so a Second Printing Boss fight's exchange receipt,
// fight log and commentary look each card up in the data the game deals. The First Printing is retired (cut-over M12),
// so its Boss fights are no longer dealt and no longer checked here.
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { loadGameData } from "../../engine/rules-loader.mjs";
import { createSecondPrintingData } from "../../engine/game.mjs";
import { withFixtureBoss } from "../fixtures/second-printing-boss-fixture.mjs";
import { withEdition } from "../../app/play/editions.ts";
import { EngineSession } from "../../app/mat/engine-session.ts";
import { clashCardByCatalogId } from "../../app/mat/clash-engine.ts";
import { latestExchange } from "../../app/mat/mat-view.ts";
import { fightLog } from "../../app/mat/fight-log.ts";
import { sessionCard, sessionCardName } from "../../app/mat/session-card-name.ts";

const read = (path) => JSON.parse(readFileSync(new URL(`../../${path}`, import.meta.url), "utf8"));
const runtime = read("content/editions/second-printing/runtime.json");
const statuses = read("content/editions/second-printing/statuses.json");
const base = await loadGameData();
const LADDER = base.definition.modes.find((mode) => mode.id === "dojo-drama").boss;
const runtimePack = { cards: runtime.cards, programs: runtime.programs, statuses, learnedCombos: runtime.learnedCombos };
const runtimeData = createSecondPrintingData(base, runtimePack);
const realBoss = runtimeData.cards.filter((card) => card.subtype === "Boss Profile" || LADDER.arsenal.subtypes.includes(card.subtype)).map((card) => card.catalogId);
const completed = createSecondPrintingData(base, withFixtureBoss(runtimePack, { size: LADDER.arsenal.size, keep: realBoss, attacksOnly: true }).pack);

const TEAM = ["DDB-CHR-CORE-001", "DDB-CHR-CORE-002", "DDB-CHR-CORE-003"];
const TABLE = { tempo: true, locations: true, balancedMarket: true, houseRules: [] };
const bossSetup = (edition) => ({ mode: "dojo-drama", seed: 11, fighters: [TEAM[0]], rosters: [TEAM], humanSeats: [], rulesVersion: "test", difficulty: "certified", table: withEdition(TABLE, edition) });

function playedOut(edition) {
  const original = EngineSession.secondPrintingData;
  EngineSession.secondPrintingData = () => completed;
  try {
    const session = new EngineSession(bossSetup(edition));
    for (let step = 0; step < 400 && !session.over; step += 1) session.stepBots(200);
    return session.game;
  } finally { EngineSession.secondPrintingData = original; }
}
const attacks = (game) => game.events.filter((event) => event.type === "attack");

test("a Second Printing game names a shared catalog ID as its own card", () => {
  const sp = playedOut("second-printing");
  assert.equal(sessionCardName(sp, "DDB-BDF-CORE-001"), "Hard-Hat Complaint Box");
  assert.equal(clashCardByCatalogId("DDB-BDF-CORE-001"), undefined, "the base catalog holds no Boss card: the name is the Second Printing's");
  assert.equal(sessionCard(sp, 7), null);
  assert.equal(sessionCardName(sp, "NOT-A-CARD"), "a card");
});

test("a Second Printing Boss fight's exchange receipt and fight log show the cards it dealt, the Boss's Attacks included", () => {
  const game = playedOut("second-printing");
  const struck = attacks(game);
  assert.ok(struck.some((event) => game.players[event.attacker]?.isBoss), "the Boss attacked");
  const exchange = latestExchange(game);
  assert.equal(exchange.attackCard, game.data.byId.get(struck.at(-1).card), "the receipt shows the Second Printing card face");
  // The log reads the latest 160 events (app/mat/mat-view.ts).
  const played = attacks({ events: game.events.slice(-160) }).filter((event) => game.data.byId.get(event.card)?.edition === "second-printing");
  assert.ok(played.length > 0, "this fight plays Second Printing Attacks");
  const log = fightLog(game, 0, 10_000).join("\n");
  for (const event of played) assert.ok(log.includes(game.data.byId.get(event.card).name), `the log names ${event.card} as dealt`);
});

