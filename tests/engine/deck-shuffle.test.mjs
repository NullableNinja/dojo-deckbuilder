// Deck shuffles on the event stream (docs/deck-shuffle.md): every time a seat's deck is shuffled the engine says so
// as { type: "shuffle", player, reason, cards }, counts it in game.shuffleStats, and draws exactly the dice it drew
// before shuffles were reported. Plus the generic shuffle effect (core.shuffle / program action "shuffleDeck"). On the
// Second Printing engine (the First Printing cases went with the printing, cut-over M12).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadGameData } from "../../engine/rules-loader.mjs";
import { createSecondPrintingModeGame } from "../../engine/game-factory.mjs";
import { createSecondPrintingData, SecondPrintingGame } from "../../engine/game.mjs";
import { inspectProgram, runTrigger } from "../../engine/effects/effect-program.mjs";
import { cloneGame } from "../../engine/game-clone.mjs";
import { applyPosition } from "../../engine/positions.mjs";
import { baselinePolicy } from "../../engine/bots/policies.mjs";
import { difficultyPolicy } from "../../engine/bots/difficulty.mjs";
import { Rng } from "../../engine/rng.mjs";
import { buildCardEffectAggregate } from "../../scripts/lib/card-effect-registry.mjs";
import { seatGame } from "../helpers/seats.mjs";

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const data = await loadGameData();
const second = createSecondPrintingData(data, { cards: read("../../content/editions/second-printing/cards.json").cards, programs: read("../../content/editions/second-printing/effects.json").programs, statuses: read("../../content/editions/second-printing/statuses.json") });
const fighters = data.cards.filter((card) => card.cardType === "Character");
const shuffles = (game, from = 0) => game.events.slice(from).filter((event) => event.type === "shuffle");
const printings = {
  second: (seed = 3) => new SecondPrintingGame(second, { seed, characters: [fighters[0], fighters[1]] }),
};

for (const [printing, make] of Object.entries(printings)) {
  test(`${printing} printing: the opening deal reports one setup shuffle per seat, with the deck's size`, () => {
    const game = make();
    const setup = shuffles(game).filter((event) => event.reason === "setup");
    assert.ok(setup.length >= 2, "at least one per seat (a mulligan adds another)");
    assert.deepEqual([...new Set(setup.map((event) => event.player))].sort(), [0, 1]);
    for (const event of setup) assert.ok(event.cards > 0 && event.round === 1);
    assert.equal(game.shuffleStats.byReason.setup, setup.length);
    assert.equal(game.shuffleStats.total, setup.length);
  });

  test(`${printing} printing: an empty deck refills from the discard pile with a refill shuffle that counts the cards`, () => {
    const game = make();
    const player = game.players[0];
    player.discard.push(...player.deck.splice(0));
    const pile = player.discard.length;
    const before = game.events.length;
    // The dice the refill must use: the same shuffle, on a copy of the generator.
    const dice = Object.assign(Object.create(Object.getPrototypeOf(game.rng)), game.rng);
    const expected = dice.shuffle(player.discard.slice());
    game.draw(player, 1);
    const [event] = shuffles(game, before);
    assert.deepEqual({ type: event.type, player: event.player, reason: event.reason, cards: event.cards }, { type: "shuffle", player: 0, reason: "refill", cards: pile });
    assert.equal(player.hand.at(-1), expected.at(-1), "the refill drew exactly the dice it always drew");
    assert.deepEqual(player.deck, expected.slice(0, -1));
    assert.equal(game.shuffleStats.byReason.refill, 1);
    assert.equal(game.shuffleStats.bySeat[0] >= 2, true);
    // Nothing to refill from: no shuffle, no event.
    player.deck.length = 0; player.discard.length = 0;
    const quiet = game.events.length;
    game.draw(player, 1);
    assert.equal(shuffles(game, quiet).length, 0);
  });

  test(`${printing} printing: a whole match reports its refills but records, replays and counts exactly as before`, () => {
    const game = make(11);
    const result = game.run({ policy: baselinePolicy, maxSteps: 60000 });
    const reported = shuffles(game);
    assert.ok(reported.some((event) => event.reason === "refill"), "a full match reshuffles at least once");
    assert.equal(result.events.some((event) => event.type === "shuffle"), false, "the recorded match leaves shuffles out");
    assert.deepEqual(result.events, game.events.filter((event) => event.type !== "shuffle"));
    assert.equal(game.shuffleStats.total, reported.length);
    // The same match with shuffle reports switched off: the record (telemetry, events, dice) is identical, including
    // for a Student bot, whose replay-safe randomness reads the event log's length.
    for (const policy of [baselinePolicy, difficultyPolicy("student")]) {
      const loud = make(11); const heard = loud.run({ policy, maxSteps: 60000 });
      const silent = make(11); silent.reportShuffle = () => {};
      const quiet = silent.run({ policy, maxSteps: 60000 });
      const { state: _a, ...record } = heard; const { state: _b, ...quietRecord } = quiet;
      assert.equal(JSON.stringify(record), JSON.stringify(quietRecord));
      assert.equal(JSON.stringify(loud.rng), JSON.stringify(silent.rng));
      assert.ok(shuffles(loud).length > 0);
    }
  });

  test(`${printing} printing: the generic shuffle effect shuffles a deck (optionally with its discard) with the seeded RNG`, () => {
    const game = make();
    const [me, them] = game.players;
    const source = me.hand[0];
    const before = game.events.length;
    const deckSize = me.deck.length;
    me.discard.push(me.hand.pop());
    const dice = Object.assign(Object.create(Object.getPrototypeOf(game.rng)), game.rng);
    const expected = dice.shuffle(me.deck.slice());
    game.applyCardEffects(me, source, "onPlay", { effectOverride: [{ id: "s", effect: "core.shuffle", action: "shuffleDeck", trigger: "onPlay", target: "self", duration: "immediate" }] });
    assert.deepEqual(me.deck, expected, "the deck alone, shuffled by the game's own dice");
    assert.equal(me.discard.length, 1, "the discard pile stays put without includeDiscard");
    game.applyCardEffects(me, source, "onPlay", { effectOverride: [{ id: "s", effect: "core.shuffle", action: "shuffleDeck", trigger: "onPlay", target: "self", duration: "immediate", conditions: [{ kind: "includeDiscard", value: true }] }] });
    assert.equal(me.discard.length, 0); assert.equal(me.deck.length, deckSize + 1);
    const theirs = them.deck.length;
    game.applyCardEffects(me, source, "onPlay", { opponent: them, effectOverride: [{ id: "s", effect: "core.shuffle", action: "shuffleDeck", trigger: "onPlay", target: "opponent", duration: "immediate" }] });
    assert.deepEqual(shuffles(game, before).map(({ player, reason, cards }) => ({ player, reason, cards })), [
      { player: 0, reason: "effect", cards: deckSize }, { player: 0, reason: "effect", cards: deckSize + 1 }, { player: 1, reason: "effect", cards: theirs },
    ]);
    assert.equal(game.telemetry.unsupportedEffects, 0);
    // An empty deck is not shuffled: no dice, no report.
    me.deck.length = 0; me.discard.length = 0;
    const state = JSON.stringify(game.rng);
    assert.equal(game.shuffleDeck(me), false);
    assert.equal(JSON.stringify(game.rng), state);
  });
}

test("Second Printing programs: shuffleDeck is inspected strictly and runs through the host for the right seat", () => {
  assert.deepEqual(inspectProgram([{ trigger: "onPlay", action: "shuffleDeck" }]), []);
  assert.deepEqual(inspectProgram([{ trigger: "onPlay", action: "shuffleDeck", target: "opponent", options: { includeDiscard: true } }]), []);
  assert.ok(inspectProgram([{ trigger: "onPlay", action: "shuffleDeck", options: { bottomOnly: true } }]).some((reason) => reason.includes("shuffleDeck option")));
  assert.ok(inspectProgram([{ trigger: "onPlay", action: "shuffleDeck", options: { includeDiscard: "yes" } }]).includes("shuffleDeck includeDiscard"));
  assert.ok(inspectProgram([{ trigger: "onPlay", action: "shuffleDeck", amount: 2 }]).includes("shuffleDeck amount"));
  assert.ok(inspectProgram([{ trigger: "onPlay", action: "shuffleDeck", target: "everyone" }]).includes("shuffleDeck target everyone"));
  // Through the real Second Printing host: the opponent's deck and discard, shuffled together.
  const game = printings.second(5);
  const them = game.players[1];
  them.discard.push(...them.deck.splice(0, 4));
  const total = them.deck.length + them.discard.length;
  const before = game.events.length;
  game.host().shuffleDeck(1, { includeDiscard: true });
  assert.equal(them.discard.length, 0);
  assert.deepEqual(shuffles(game, before).map(({ player, reason, cards }) => ({ player, reason, cards })), [{ player: 1, reason: "effect", cards: total }]);
});

test("Second Printing programs: the interpreter hands shuffleDeck to the host with the target seat and the option", () => {
  const calls = [];
  const host = {
    isActive: () => true, isBoss: () => false, phase: () => "Yell", opponentId: (id) => 1 - id, periodKey: () => "r1t1", limitUses: () => 0, useLimit: () => {},
    shuffleDeck: (id, options) => calls.push([id, options]),
  };
  const run = { host, actorId: 0, sourceId: "card#1", ctx: {}, bindings: {} };
  runTrigger(run, [{ trigger: "onPlay", action: "shuffleDeck" }, { trigger: "onPlay", action: "shuffleDeck", target: "opponent", options: { includeDiscard: true } }], "onPlay");
  assert.deepEqual(calls, [[0, { includeDiscard: false }], [1, { includeDiscard: true }]]);
});

test("core.shuffle hydrates from the vocabulary as a generic action (no resolver) and rejects unknown targets", () => {
  const vocabulary = read("../../content/effects.json");
  const source = read("../../content/dojo-game.json");
  const card = data.cards.find((entry) => entry.cardType === "Starter");
  const build = (effect) => buildCardEffectAggregate({ source, vocabulary, cards: { cards: [card] }, families: [{ file: "test.json", family: "Starter", registry: { cards: { [card.catalogId]: { name: card.name, effects: [effect] } } } }] });
  const built = build({ id: "shuffle", effect: "core.shuffle", trigger: "onPlay", conditions: [{ kind: "includeDiscard", value: true }] });
  assert.throws(() => build({ id: "shuffle", effect: "core.shuffle", trigger: "onPlay", target: "chosen-card" }), /does not allow target/);
  const [effect] = built.cards[card.catalogId].effects;
  assert.deepEqual({ action: effect.action, target: effect.target, duration: effect.duration, resolver: effect.resolver }, { action: "shuffleDeck", target: "self", duration: "immediate", resolver: undefined });
  const schema = read("../../content/card-effect.schema.json");
  assert.ok(schema.properties.action.enum.includes("shuffleDeck"), "the effect schema knows the generic action");
  assert.equal(vocabulary.effects["core.shuffle"].implementation, "generic");
  assert.ok(vocabulary.conditions.includeDiscard);
  // No printed card uses it yet: card content is the owner's call.
  const generated = read("../../app/data/card-effects.json");
  assert.equal(JSON.stringify(generated).includes("core.shuffle"), false);
});

test("multi-seat tables report each seat's own shuffles (Free-for-All, Tag Team) and a Boss's Arsenal refills", () => {
  for (const [mode, players] of [["standard-clash", 4], ["tag-team", 4]]) {
    const game = seatGame(mode, { seed: 2, players, ...(mode === "tag-team" ? { teams: [[0, 2], [1, 3]] } : {}) });
    const setupSeats = new Set(shuffles(game).filter((event) => event.reason === "setup").map((event) => event.player));
    assert.deepEqual([...setupSeats].sort(), [0, 1, 2, 3], `${mode}: every seat's opening shuffle`);
    const seat = game.players[3];
    seat.discard.push(...seat.deck.splice(0));
    const before = game.events.length;
    game.draw(seat, 1);
    assert.deepEqual(shuffles(game, before).map(({ player, reason }) => ({ player, reason })), [{ player: 3, reason: "refill" }]);
  }
  const boss = createSecondPrintingModeGame(second, { seed: 4, mode: "dojo-drama" });
  boss.run({ policy: baselinePolicy, maxSteps: 80000 });
  const bossShuffles = shuffles(boss).filter((event) => event.player === boss.boss.id);
  assert.ok(bossShuffles.some((event) => event.reason === "setup"), "the Boss's Arsenal is shuffled for its stage");
});

test("previews and positions: a cloned game reports into its own stream, and a redeal is a setup shuffle", () => {
  const game = printings.second(8);
  const copy = cloneGame(game);
  copy.draw(copy.players[0], 40);
  assert.equal(shuffles(game).filter((event) => event.reason === "refill").length, 0, "the real table hears nothing");
  const dealt = printings.second(9);
  const before = dealt.events.length;
  applyPosition(dealt, { seats: [{ redeal: true }] });
  assert.deepEqual(shuffles(dealt, before).map(({ player, reason }) => ({ player, reason })), [{ player: 0, reason: "setup" }]);
});

test("the Rng shuffle the engine reports is the one it always used (Fisher-Yates over the seeded generator)", () => {
  const a = new Rng(42); const b = new Rng(42);
  assert.deepEqual(a.shuffle([1, 2, 3, 4, 5]), b.shuffle([1, 2, 3, 4, 5]));
});
