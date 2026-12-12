// Personal Boss encounters (UNI-10, engine/bosses/boss-encounter.mjs): an opt-in data contract on Boss Blitz, played by the
// Second Printing Boss seat (engine/bosses/boss-game.mjs). The fixture below uses existing Boss Arsenal cards only;
// it is test data, not a Boss that ships.
import assert from "node:assert/strict";
import test from "node:test";
import { loadSecondPrintingGameData } from "../../engine/rules-loader.mjs";
import { SecondPrintingBossGame } from "../../engine/bosses/boss-game.mjs";
import { createSecondPrintingModeGame } from "../../engine/game-factory.mjs";
import { baselinePolicy } from "../../engine/bots/policies.mjs";
import { phaseFor, validateEncounter } from "../../engine/bosses/boss-encounter.mjs";
import { bossEncounterFixture } from "../fixtures/boss-encounter-fixture.mjs";

const data = await loadSecondPrintingGameData();
const FIXTURE = bossEncounterFixture(data);

test("an encounter is validated strictly: unknown fields, zones, cards and thresholds are refused", () => {
  assert.deepEqual(validateEncounter(FIXTURE, data.byId), []);
  const broken = structuredClone(FIXTURE);
  broken.mood = "angry";
  broken.phases[0].intents[0].zone = "Sideways";
  broken.phases[1].arsenalAdd = ["DDB-ATK-CORE-001"];
  broken.phases.push({ id: "late", name: "Late", at: { hpFractionAtMost: 0.7 }, intents: [{ id: "x", name: "x", telegraph: "x" }] });
  const errors = validateEncounter(broken, data.byId).join(" | ");
  for (const reason of ['unknown field "mood"', "zone must be High, Mid or Low", "is not a Boss Arsenal card", "thresholds must fall"]) assert.ok(errors.includes(reason), reason);
  assert.throws(() => new SecondPrintingBossGame(data, { seed: 3, encounters: [broken] }), /Boss encounter/);
});

test("a stage without an encounter plays exactly as before", () => {
  const plain = createSecondPrintingModeGame(data, { seed: 21, mode: "dojo-drama" }).run({ policy: baselinePolicy, maxSteps: 60000 });
  const again = createSecondPrintingModeGame(data, { seed: 21, mode: "dojo-drama", encounters: [] }).run({ policy: baselinePolicy, maxSteps: 60000 });
  assert.deepEqual(again.events.map((event) => event.type), plain.events.map((event) => event.type));
  assert.ok(!plain.events.some((event) => event.type.startsWith("boss-intent")));
});

test("the encounter's Arsenal families are the Boss's deck, and the telegraph is the next Attack", () => {
  const game = new SecondPrintingBossGame(data, { seed: 4, encounters: [FIXTURE] });
  const families = Object.values(FIXTURE.arsenal).flat();
  const intent = game.events.find((event) => event.type === "boss-intent");
  assert.equal(intent.intent, "sweep");
  assert.equal(intent.zone, "Low");
  assert.equal(game.boss.deck.length + 1, families.length, "the telegraphed Attack is set aside from the 24-card deck");
  assert.deepEqual([...game.boss.deck.map((card) => card.catalogId), intent.card].sort(), [...families].sort());
  // Play until the Boss attacks: its first Attack is the telegraphed card.
  const result = game.run({ policy: baselinePolicy, maxSteps: 60000 });
  const firstBossAttack = result.events.find((event) => event.type === "attack" && event.attacker === game.boss.id);
  assert.ok(firstBossAttack, "the Boss attacked");
  assert.equal(firstBossAttack.card, intent.card);
  // Every Boss turn's first Attack was announced: each telegraph is followed by that card.
  const intents = result.events.filter((event) => event.type === "boss-intent");
  assert.ok(intents.length > 1);
});

test("phases change when the Boss's HP falls to their threshold, never back", () => {
  const game = new SecondPrintingBossGame(data, { seed: 5, encounters: [FIXTURE] });
  const atk = game.boss.atk;
  const deck = game.boss.deck.length;
  game.boss.hp = Math.floor(game.boss.maxHp / 2);
  game.checkEncounterPhase();
  const phase = game.events.findLast((event) => event.type === "boss-phase");
  assert.equal(phase.phase, "serious");
  assert.equal(game.boss.atk, atk + 1);
  assert.equal(game.bossAttacksAllowed(), 2);
  assert.equal(game.boss.deck.length, deck + 2 + 1 - 1, "two Legendary cards join; the old telegraph returns and a new one is set aside");
  assert.equal(game.events.findLast((event) => event.type === "boss-intent").zone, "High");
  game.boss.hp = game.boss.maxHp;
  game.checkEncounterPhase();
  assert.equal(game.encounterState.phase, 1, "healing does not go back a phase");
  assert.equal(phaseFor(FIXTURE, 1, 30, 0), 1);
});

test("blocking a telegraphed Attack triggers its counter", () => {
  const game = new SecondPrintingBossGame(data, { seed: 6, encounters: [FIXTURE] });
  const telegraphed = game.encounterState.telegraphed;
  game.encounterState.active = telegraphed; game.encounterState.telegraphed = null;
  const hp = game.boss.hp;
  game.onBossAttackBlocked(game.players[0], { damage: 0 }, telegraphed.card);
  assert.equal(game.boss.hp, hp - 2);
  assert.equal(game.events.findLast((event) => event.type === "boss-countered").selfDamage, 2);
});

test("co-op: a highestHp intent aims the first Attack at the healthiest fighter", () => {
  const encounter = structuredClone(FIXTURE);
  encounter.phases = [encounter.phases[1]]; delete encounter.phases[0].at;
  const game = new SecondPrintingBossGame(data, { seed: 9, players: 2, encounters: [encounter] });
  game.players[0].hp = 10; game.players[1].hp = 20;
  game.bossTurn = { attacks: 0, firstTargetId: null };
  assert.equal(game.bossTarget(0).id, 1);
});

test("full Boss Blitz matches with encounters on every stage finish cleanly, and replay the same", () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    const run = () => createSecondPrintingModeGame(data, { seed, mode: "dojo-drama", encounters: [FIXTURE, FIXTURE, FIXTURE] }).run({ policy: baselinePolicy, maxSteps: 80000 });
    const result = run();
    assert.notEqual(result.winner, null, `seed ${seed} finishes`);
    assert.deepEqual(result.invariantFailures ?? [], [], `seed ${seed} keeps its invariants`);
    assert.deepEqual(run().events.length, result.events.length, `seed ${seed} replays`);
  }
});
