// Cut-over milestone 4 (docs/second-printing-cutover-plan.md): the Daily Bout and the weekly Incidents on the Second
// Printing Market. With the switch on, both tables follow the main printing; every Incident must play to a finish there
// and still do what its notice says, and a week of Daily Bouts must play to a finish on a balanced Second Printing row.
import test from "node:test";
import assert from "node:assert/strict";
import { EngineSession } from "../../app/mat/engine-session.ts";
import { withEdition } from "../../app/play/editions.ts";
import { editionFor, withSwitch } from "../../app/play/edition-policy.ts";
import { INCIDENTS } from "../../app/home/bulletin.ts";
import { DAILY_DIFFICULTY, DAILY_TABLE, DAILY_EPOCH_DAY } from "../../app/today/daily-bout.ts";
import { dailyChallenge } from "../../app/today/daily-challenge.ts";
import { clashData } from "../../app/mat/clash-engine.ts";
import game from "../../content/dojo-game.json" with { type: "json" };

const ON = withSwitch(true);
const fighters = clashData().cards.filter((card) => card.cardType === "Character").map((card) => card.catalogId);
const incident = (id) => INCIDENTS.find((entry) => entry.id === id);

/** A Quick Duel of an activity's table, in the printing the switched-on policy deals it. */
function table(activity, options, seed, pair = [fighters[0], fighters[4]]) {
  const edition = editionFor(activity, undefined, ON);
  assert.equal(edition, "second-printing", `${activity} follows the main printing once the switch is on`);
  return new EngineSession({ mode: "quick-duel", seed, fighters: pair, humanSeats: [], rulesVersion: "t", table: withEdition(options, edition), difficulty: DAILY_DIFFICULTY });
}
/** Plays to the end, recording the Market row at the start of every round. */
function playOut(session) {
  const rows = [];
  for (let step = 0; step < 6000 && session.game.winner === null; step += 1) {
    if (rows.length < session.game.round) rows.push(session.game.market.map((card) => card.catalogId));
    session.stepBots(1);
  }
  assert.notEqual(session.game.winner, null, "plays to a finish");
  assert.equal(session.stuck, null);
  return rows;
}
const events = (session, type) => session.game.events.filter((event) => event.type === type);
const tempoParts = (session) => events(session, "attack").flatMap((event) => event.breakdown?.attackParts ?? []).filter((part) => /tempo/i.test(part.label));
const isKind = (card, kind) => card.subtype === kind || card.designType === kind;

test("every Incident plays to a finish on the Second Printing Market", () => {
  for (const entry of INCIDENTS) for (const seed of [3, 8]) {
    const session = table("incident", entry.table, seed);
    assert.equal(session.setup.edition, "second-printing", entry.id);
    assert.ok(session.game.market.every((card) => card.edition === "second-printing"), `${entry.id}: a Second Printing Market`);
    playOut(session);
  }
});

test("Market Scramble: the whole row is replaced every round", () => {
  const rows = playOut(table("incident", incident("market-scramble").table, 3));
  assert.ok(rows.length > 2);
  rows.slice(1).forEach((row, index) => assert.ok(!row.some((id) => rows[index].includes(id)), `round ${index + 2} is a new row`));
  const calm = playOut(table("incident", { ...incident("market-scramble").table, houseRules: [] }, 3));
  assert.ok(calm.slice(1).some((row, index) => row.some((id) => calm[index].includes(id))), "without it, bought-around cards stay");
});

test("Fast Belts: the notice states the thresholds the Second Printing table plays", () => {
  const rule = game.definition.tableOptions.find((option) => option.id === "houseRules").variants.find((variant) => variant.id === "fast-belts").beltThresholds;
  const fast = table("incident", incident("fast-belts").table, 3).game.definition.progression.belts;
  const normal = table("incident", { ...incident("fast-belts").table, houseRules: [] }, 3).game.definition.progression.belts;
  const from = normal.findIndex((belt) => belt.name === rule.fromBelt);
  const saved = normal.map((belt, index) => belt.xp - fast[index].xp);
  assert.ok(saved.slice(0, from).every((amount) => amount === 0), "earlier Belts are unchanged");
  assert.ok(saved.slice(from + 1).every((amount) => amount === rule.reduceBy), `every later Belt needs ${rule.reduceBy} XP less`);
  const words = ["zero", "one", "two", "three", "four", "five"];
  assert.match(incident("fast-belts").notice, new RegExp(`from ${rule.fromBelt} Belt up needs ${words[rule.reduceBy]} XP less \\(${words[saved[from]]} for ${rule.fromBelt}\\)`));
});

test("Slow Motion and Power Outage: no Tempo bonus; the Outage also has no Location and no scene change", () => {
  const slow = table("incident", incident("no-tempo").table, 3); playOut(slow);
  assert.equal(tempoParts(slow).length, 0);
  const outage = table("incident", incident("power-outage").table, 3); playOut(outage);
  assert.equal(tempoParts(outage).length, 0);
  assert.equal(outage.game.currentLocation, null);
  assert.equal(events(outage, "scene-change").length, 0);
  const normal = table("daily", DAILY_TABLE, 3); playOut(normal);
  assert.ok(tempoParts(normal).length > 0, "a normal table does give the Tempo bonus");
});

test("Open Market: the opening row is the top of the deck, not the balanced row", () => {
  const balancedOpens = (session) => ["Attack", "Defense", "Kata"].every((kind, index) => isKind(session.game.market[index], kind));
  let unbalanced = 0;
  for (let seed = 1; seed <= 8; seed += 1) {
    assert.ok(balancedOpens(table("daily", DAILY_TABLE, seed)), `seed ${seed}: the balanced row opens with an Attack, a Defense and a Kata`);
    if (!balancedOpens(table("incident", incident("open-market").table, seed))) unbalanced += 1;
  }
  assert.ok(unbalanced >= 6, "an open Market rarely happens to open the same way");
});

test("a week of Daily Bouts plays to a finish on a balanced Second Printing row", () => {
  for (let day = DAILY_EPOCH_DAY + 14; day < DAILY_EPOCH_DAY + 21; day += 1) {
    const bout = dailyChallenge(day);
    const session = table("daily", DAILY_TABLE, bout.seed, [bout.fighterId, bout.opponentId]);
    const row = session.game.market;
    for (const kind of ["Attack", "Defense", "Kata"]) assert.ok(row.some((card) => isKind(card, kind)), `day ${day}: the row holds a ${kind}`);
    playOut(session);
  }
});
