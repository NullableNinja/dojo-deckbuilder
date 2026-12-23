// The Boss fixture game the Boss card tests play (tests/engine/boss-cards.test.mjs and the Boss host tests): the real
// cards under test inside the fixture Boss (tests/fixtures/second-printing-boss-fixture.mjs), on the canonical starters,
// with no scene in play, and the moves those tests make (a Boss strike, a player strike, a Guard, a reveal).
import { readFileSync } from "node:fs";
import { loadGameData } from "../../engine/rules-loader.mjs";
import { createSecondPrintingData as createRewrittenData, CANONICAL_STARTERS } from "../../engine/game.mjs";
import { SecondPrintingBossGame } from "../../engine/bosses/boss-game.mjs";
import { stageFits } from "../../engine/bosses/boss-seat.mjs";
import { withFixtureBoss } from "../fixtures/second-printing-boss-fixture.mjs";

// These cards' tests are built on the canonical starter deck (a Power 2 Jab with no effect, plain starter Defenses) as
// scaffolding: they keep it, so only the card under test acts. The rewritten starters have their own tests.
export const createSecondPrintingData = (base, pack) => createRewrittenData(base, pack, { starters: CANONICAL_STARTERS });
export const read = (file) => JSON.parse(readFileSync(new URL(`../../content/editions/second-printing/${file}`, import.meta.url), "utf8"));
export const pack = { cards: read("cards.json").cards, programs: read("effects.json").programs, statuses: read("statuses.json"), learnedCombos: read("learned-combos.json") };
export const coverage = read("coverage.json").cards;
export const base = await loadGameData();
export const LADDER = base.definition.modes.find((mode) => mode.id === "dojo-drama").boss;

const dataFor = new Map();
/** Second Printing data with the fixture Boss and these real Boss cards kept. */
export function dataKeeping(ids) {
  const key = ids.join(",");
  if (!dataFor.has(key)) dataFor.set(key, createSecondPrintingData(base, withFixtureBoss(pack, { size: LADDER.arsenal.size, keep: ids }).pack));
  return dataFor.get(key);
}

/**
 * A solo game with these real cards in it, no scene in play, a player who blocks nothing by DEF, and a Boss whose DEF
 * stops nothing. The Boss is a real Profile among the cards, on a stage it fits, or else the fixture's Courier (whose
 * only rule is "on Hit, Ink Blot"), so no other Boss Rule changes the numbers a test reads.
 */
export function gameWith(ids, config = {}) {
  const data = dataKeeping(ids);
  const real = ids.map((id) => data.byId.get(id)).find((card) => card?.subtype === "Boss Profile");
  const profile = real ?? data.cards.find((card) => card.name === "Fixture Courier");
  const stagePlan = config.stagePlan ?? [LADDER.stages.find((entry) => stageFits(profile, entry)).id];
  const game = new SecondPrintingBossGame(data, { seed: 5, mode: "dojo-drama", ...config, stagePlan, bossProfiles: stagePlan.map(() => profile.catalogId) });
  // No scene: the opening Location's On Reveal questions (each player in turn) are dropped with it.
  game.locationDeck = []; game.locationDiscard = []; game.currentLocation = null; game.clearChoices();
  const [player] = game.humans();
  player.def = 0; game.boss.def = 0;
  return { game, data, boss: game.boss, player };
}
export const instance = (game, catalogId) => game.cardInstance(game.data.byId.get(catalogId));

/** The Boss strikes the player with a Boss Attack (in its hand, as the Boss Turn plays it). */
export function bossStrikes(game, catalogId, { zone, defenseCard } = {}) {
  const attack = instance(game, catalogId);
  game.boss.hand.push(attack);
  const [player] = game.humans();
  if (defenseCard) player.hand.push(defenseCard);
  return game.resolveAttack(game.boss, player, attack, { zone: zone ?? attack.zone, defenseCard });
}
/** A player Attack card (a plain starter, or a printed card) in the player's hand. */
export function playerAttack(game, catalogId = null) {
  const card = catalogId ? instance(game, catalogId) : game.cardInstance(game.data.cards.find((entry) => entry.subtype === "Starter" && Number(entry.stats?.["Attack Power"]) > 0));
  game.humans()[0].hand.push(card);
  return card;
}
/** The player declares an Attack against the Boss (the sources hear it) and it resolves. */
export function playerStrikes(game, card, zone) {
  const [player] = game.humans();
  game.attackDeclared(player, game.boss, card, zone, false);
  return game.resolveAttack(player, game.boss, card, { zone });
}
/** A Defense card the player can block with (a starter Defense). */
export const starterDefense = (game) => game.cardInstance(game.data.cards.find((card) => card.subtype === "Starter" && Number(card.stats?.Guard) > 0 && !game.data.secondPrinting.programs.get(card.catalogId)));
/** A Boss Attack the fixture keeps with no Power rule of its own (a control strike). */
export const plainBossAttack = (game) => game.data.cards.find((card) => card.catalogId.startsWith("FIX-BAT")).catalogId;
/** The Boss's Attack Power on a plain Boss Attack, beyond its own card: what Boss markers and rules add. */
export const bossBonus = (game) => { const id = plainBossAttack(game); return bossStrikes(game, id).attack - Number(game.data.byId.get(id).stats["Attack Power"]) - game.boss.atk; };
export const reveal = (game, ...cards) => { game.boss.deck = [instance(game, plainBossAttack(game)), ...cards.reverse()]; return game.revealUntilAttack(game.humans()[0]); };
export const startBossTurn = (game) => { game.bossTurn = { attacks: 0, firstTargetId: null }; game.beginBossTurn(); };
export const nextRound = (game) => { game.round += 1; };
export const guard = (game, catalogId) => { game.boss.guardCard = instance(game, catalogId); return game.boss.guardCard; };
export const fixtureGuard = (game, zone) => game.data.cards.find((card) => card.catalogId.startsWith("FIX-BDF") && card.zone === zone).catalogId;
