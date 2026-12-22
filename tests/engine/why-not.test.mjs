// The engine's read-only "why can't I play this" query (engine/why-not.mjs; docs/card-faces-plan.md step 6), on the
// Second Printing (the First Printing cases went with the printing, cut-over M12): one seeded position per reason, the parity sweep ("legal" always means "no reason"), no mutation and no
// dice, and the cost of asking for a whole hand.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadGameData } from "../../engine/rules-loader.mjs";
import { CANONICAL_STARTERS, SecondPrintingGame, createSecondPrintingData } from "../../engine/game.mjs";
import { HAND_WINDOWS, WHY_NOT_KINDS, whyNotPlayable, whyNotPlayableHand } from "../../engine/why-not.mjs";

const base = await loadGameData();
const fighters = base.cards.filter((card) => card.cardType === "Character");

// The Second Printing on the same pinned card programs as tests/engine/game.test.mjs (rewritten cards frozen),
// so the cost and condition positions do not move as card designs are rewritten.
const read = (file) => JSON.parse(readFileSync(new URL(`../../content/editions/second-printing/${file}`, import.meta.url), "utf8"));
const currentPack = { cards: read("cards.json").cards, programs: read("effects.json").programs, statuses: read("statuses.json") };
const frozenPack = JSON.parse(readFileSync(new URL("../fixtures/second-printing-programs-2026-12-05.json", import.meta.url), "utf8"));
const rewrittenIds = new Set(JSON.parse(readFileSync(new URL("../../content/editions/second-printing/source/shared-effects-cards.json", import.meta.url), "utf8")).filter((card) => !card.starterCopies).map((card) => card.catalogId));
const frozenCards = new Map(frozenPack.cards.map((card) => [card.catalogId, card]));
const pinnedPack = {
  ...currentPack,
  cards: currentPack.cards.map((card) => rewrittenIds.has(card.catalogId) ? frozenCards.get(card.catalogId) : card),
  programs: { ...currentPack.programs, ...Object.fromEntries([...rewrittenIds].map((id) => [id, frozenPack.programs[id]])) },
};
const pinnedData = createSecondPrintingData(base, pinnedPack, { starters: CANONICAL_STARTERS });
const liveData = createSecondPrintingData(base, currentPack);

const PRINTINGS = {
  second: { data: pinnedData, make: (seed, data = pinnedData) => withoutScenes(new SecondPrintingGame(data, { seed, characters: [fighters[0], fighters[1]] })) },
};

function withoutScenes(game) { game.locationDeck = []; game.locationDiscard = []; game.currentLocation = null; game.clearChoices(); return game; }
/** A game at the first player's Yell, with empty hands, so each test holds only the cards it is about. */
function atYell(printing, seed = 7) {
  const game = PRINTINGS[printing].make(seed);
  for (const player of game.players) player.deck.push(...player.hand.splice(0));
  for (let guard = 0; game.phase !== "Yell" && guard < 20; guard += 1) {
    if (game.phase === "Honor") game.advanceAutomaticEvents();
    else assert.ok(game.applyAction({ type: "pass", playerId: game.activePlayer }));
  }
  assert.equal(game.phase, "Yell");
  return { game, me: game.players[game.activePlayer], them: game.players[1 - game.activePlayer] };
}
const give = (game, seat, catalogId) => { const card = game.cardInstance(game.data.byId.get(catalogId)); seat.hand.push(card); return card; };
const firstCard = (data, test) => [...data.byId.values()].find(test).catalogId;
/** A plain Attack for one zone: no card program of its own, so playing it opens no choice before the strike. */
const attackId = (game) => firstCard(game.data, (card) => Number.parseInt(card.stats?.["Attack Power"], 10) > 0 && /^(High|Mid|Low)$/.test(card.zone ?? "") && !game.program?.(card));
/** A Defense card printed for one zone only. */
const defenseFor = (data, zone) => firstCard(data, (card) => card.subtype === "Defense" && card.zone === zone && Number.parseInt(card.stats?.Guard, 10) > 0);
const why = (game, seat, card) => whyNotPlayable(game, seat.id, card);

/** Declare an Attack from the active seat in a zone; the defender's window (Reaction or Defense) is then open. */
function strike(game, me, zone) {
  const card = give(game, me, attackId(game));
  card.zone = zone;
  assert.ok(game.applyAction({ type: "play-attack", playerId: me.id, cardId: card.instanceId, zone }));
  assert.ok(game.pendingChoice && HAND_WINDOWS.includes(game.pendingChoice.kind), `the defender is answering, not ${game.pendingChoice?.kind}: ${JSON.stringify(game.pendingChoice?.options)}`);
}

for (const printing of ["second"]) {
  test(`${printing} printing: whose turn it is, and an open choice`, () => {
    const { game, me, them } = atYell(printing);
    const mine = give(game, me, attackId(game));
    const theirs = give(game, them, attackId(game));
    assert.equal(why(game, me, mine), null, "your Attack in your Yell is playable");
    assert.deepEqual(why(game, them, theirs), { kind: "their-turn" });
    game.pendingChoice = { kind: "card-movement", playerId: me.id, options: [{ id: "x", label: "x" }] };
    assert.deepEqual(why(game, me, mine), { kind: "answer-first" }, "a choice of yours that is not played from hand");
    game.pendingChoice = null;
  });

  test(`${printing} printing: an Attack used outside the Yell says when; one with nobody to hit says so`, () => {
    const { game, me, them } = atYell(printing);
    const jab = give(game, me, attackId(game));
    game.addStatus(them, { action: "untargetable", duration: "endOfTurn" });
    assert.deepEqual(why(game, me, jab), { kind: "no-target" });
    game.phase = "Ascend";
    assert.deepEqual(why(game, me, jab), { kind: "timing", window: "Yell" });
    game.phase = "Initiate";
    assert.deepEqual(why(game, me, jab), { kind: "timing", window: "Yell" });
  });

  test(`${printing} printing: equipment is equipped in Initiate; a Defense answers a strike`, () => {
    const { game, me } = atYell(printing);
    const weapon = give(game, me, firstCard(game.data, (card) => card.subtype === "Weapon"));
    assert.deepEqual(why(game, me, weapon), { kind: "timing", window: "Initiate" });
    const defense = give(game, me, defenseFor(game.data, "High"));
    // Where a Defense may be practised in Yell (the First Printing), it is the Ascend that sends it to Defense.
    game.phase = "Ascend";
    assert.deepEqual(why(game, me, defense), game.practicable(defense) ? { kind: "timing", window: "Yell" } : { kind: "timing", window: "Defense" });
  });

  test(`${printing} printing: an Attack ban is "restricted"`, () => {
    const { game, me } = atYell(printing);
    const jab = give(game, me, attackId(game));
    game.addStatus(me, { action: "restrictAttack", duration: "endOfTurn" });
    assert.deepEqual(why(game, me, jab), { kind: "restricted" });
  });

  test(`${printing} printing: a strike names the zone a Defense misses; the attacker waits`, () => {
    const { game, me, them } = atYell(printing);
    const high = give(game, them, defenseFor(game.data, "High"));
    const low = give(game, them, defenseFor(game.data, "Low"));
    const waiting = give(game, me, attackId(game));
    strike(game, me, "High");
    if (game.pendingChoice.kind === "reaction") assert.ok(game.resolveChoice({ optionId: "pass" }));
    assert.equal(game.pendingChoice.kind, "defense");
    assert.equal(why(game, them, high), null, "the High Defense blocks");
    assert.deepEqual(why(game, them, low), { kind: "zone", incoming: "High" });
    assert.deepEqual(why(game, me, waiting), { kind: "waiting" }, "the attacker's hand waits on the answer");
  });
}

test("second printing: a Defense practised once this Yell is \"used\"; a Reaction Window comes before the block", () => {
  const { game, me, them } = atYell("second");
  const one = give(game, me, defenseFor(game.data, "High"));
  const two = give(game, me, defenseFor(game.data, "Mid"));
  assert.equal(why(game, me, two), null, "a Defense may be practised in Yell");
  assert.ok(game.applyAction({ type: "practice", playerId: me.id, cardId: one.instanceId }));
  assert.deepEqual(why(game, me, two), { kind: "used" });

  const block = give(game, them, defenseFor(game.data, "High"));
  give(game, them, firstCard(game.data, (card) => card.subtype === "Consumable" && game.consumableAnswersAttack(card)));
  strike(game, me, "High");
  assert.equal(game.pendingChoice.kind, "reaction");
  assert.deepEqual(why(game, them, block), { kind: "react-first" });
  const item = give(game, me, firstCard(game.data, (card) => card.subtype === "Reaction Item"));
  assert.deepEqual(why(game, me, item), { kind: "waiting" });
});

test("second printing: a mandatory cost it cannot pay, a \"play only if\" that does not hold, a fighter restriction", () => {
  const { game, me } = atYell("second", 53);
  const coffee = give(game, me, "DDB-KAT-PPR-001"); // "discard another card": nothing else in hand
  const before = snapshot(game);
  const dice = game.rng.state;
  assert.deepEqual(why(game, me, coffee), { kind: "cost" });
  assert.equal(game.rng.state, dice, "asking through a failing preflight rolls no dice");
  assert.deepEqual(snapshot(game), before, "asking through a failing preflight changes nothing");
  give(game, me, "DDB-STA-CORE-003");
  assert.equal(why(game, me, coffee), null);

  const burrito = give(game, me, "DDB-CON-CORE-014"); // only if Laminate would newly take
  assert.equal(why(game, me, burrito), null);
  game.giveStatus(me, "Laminate", 1);
  assert.deepEqual(why(game, me, burrito), { kind: "condition" });

  const jab = me.hand.find((card) => card.catalogId === "DDB-STA-CORE-003");
  game.restrictFighter(me.id, { actions: ["playAttack"], expires: "thisTurnEnd", source: "test" });
  assert.deepEqual(why(game, me, jab), { kind: "restricted", action: "playAttack", source: "test", until: "thisTurnEnd" }, "the card that set it, and when it ends");
});

test("second printing: Stapled with nothing left to pull the staple names the zone; another card in hand frees it", () => {
  const { game, me } = atYell("second", 11);
  const low = give(game, me, attackId(game));
  low.zone = "Low";
  assert.ok(game.giveStatus(me, "Stapled", 1, { zone: "High" }));
  const before = snapshot(game);
  const dice = game.rng.state;
  assert.deepEqual(why(game, me, low), { kind: "stapled", zone: "High" });
  assert.equal(game.rng.state, dice, "asking rolls no dice");
  assert.deepEqual(snapshot(game), before, "asking changes nothing");
  give(game, me, firstCard(game.data, (card) => card.subtype === "Defense"));
  assert.equal(why(game, me, low), null, "another card can be discarded to pull the staple");
});

test("a finished game answers NOT NOW for every card", () => {
  const { game, me } = atYell("second");
  const jab = give(game, me, attackId(game));
  game.winner = me.id;
  assert.deepEqual(why(game, me, jab), { kind: "not-now" });
});

// ---------- Parity, purity and cost over seeded matches ----------

/** What the mat may play from hand: the seat's open hand window's options, or the cards its legal actions use. */
function matPlayable(game, seatId) {
  const pending = game.pendingChoice;
  if (game.winner !== null) return new Set();
  if (pending) return new Set(pending.playerId === seatId && HAND_WINDOWS.includes(pending.kind) ? pending.options.map((option) => option.id) : []);
  if (game.activePlayer !== seatId || game.phase === "Honor") return new Set();
  return new Set(game.getLegalActions(seatId).map((action) => action.cardId).filter(Boolean));
}

/** Each reason is true of the position it was given in: the words never contradict whose turn or which window it is. */
function assertReasonHolds(game, seat, reason) {
  const pending = game.pendingChoice;
  const active = game.activePlayer === seat.id;
  const where = `${reason.kind} in ${game.phase}`;
  if (reason.kind === "their-turn") assert.ok(!active, where);
  if (reason.kind === "waiting") assert.ok(active && pending && pending.playerId !== seat.id, where);
  if (reason.kind === "answer-first") assert.ok(pending && pending.playerId === seat.id, where);
  if (reason.kind === "zone" || reason.kind === "react-first") assert.ok(pending && pending.playerId === seat.id && HAND_WINDOWS.includes(pending.kind), where);
  if (reason.kind === "zone") assert.equal(reason.incoming, pending.zone, where);
  if (reason.kind === "timing") assert.ok(active && !pending && reason.window !== game.phase, where);
  if (["no-target", "restricted", "cost", "condition", "used"].includes(reason.kind)) assert.ok(active && !pending, where);
}

const SNAPSHOT_SKIP = new Set(["data", "definition", "effects", "mode", "cardStats", "rng"]);
const snapshot = (game) => structuredClone(Object.fromEntries(Object.entries(game).filter(([key, value]) => !SNAPSHOT_SKIP.has(key) && typeof value !== "function")));

/** Plays seeded matches with the engine's own default policy, asking about every hand card at every step. */
function sweep(makeGame, seeds, onStep) {
  for (const seed of seeds) {
    const game = makeGame(seed);
    for (let step = 0; step < 500 && game.winner === null; step += 1) {
      game.advanceAutomaticEvents();
      if (game.winner !== null) break;
      onStep(game);
      if (game.pendingChoice) { assert.ok(game.resolveChoice(game.defaultChoice())); continue; }
      const legal = game.getLegalActions();
      if (!legal.length) break;
      assert.ok(game.applyAction(game.defaultAction(legal)));
    }
  }
}

const SWEEPS = {
  second: (seed) => new SecondPrintingGame(liveData, { seed, characters: [fighters[seed % fighters.length], fighters[(seed * 7 + 3) % fighters.length]] }),
};

for (const [printing, makeGame] of Object.entries(SWEEPS)) {
  test(`${printing} printing: a card has no reason exactly when the mat may play it, and every reason is in the vocabulary`, () => {
    const seen = new Set();
    sweep(makeGame, [1, 2, 3, 4, 5, 6], (game) => {
      for (const seat of game.players) {
        const playable = matPlayable(game, seat.id);
        const reasons = whyNotPlayableHand(game, seat.id);
        for (const card of seat.hand) {
          const reason = reasons.get(card.instanceId);
          assert.equal(reason === null, playable.has(card.instanceId), `${card.name} in ${game.phase}: ${JSON.stringify(reason)}`);
          assert.deepEqual(whyNotPlayable(game, seat.id, card), reason, "one card asks the same as the whole hand");
          if (reason) { assert.ok(WHY_NOT_KINDS.includes(reason.kind), reason.kind); seen.add(reason.kind); assertReasonHolds(game, seat, reason); }
        }
      }
    });
    for (const kind of ["their-turn", "waiting", "timing", "zone"]) assert.ok(seen.has(kind), `seeded play meets ${kind}`);
  });

  test(`${printing} printing: asking changes nothing and never rolls the dice`, () => {
    sweep(makeGame, [11, 12], (game) => {
      const before = snapshot(game);
      const dice = game.rng.state;
      const events = game.events.length;
      for (const seat of game.players) { whyNotPlayableHand(game, seat.id); for (const card of seat.hand) whyNotPlayable(game, seat.id, card); }
      assert.equal(game.rng.state, dice, "the random-number state is unchanged");
      assert.equal(game.events.length, events, "no event was emitted");
      assert.deepEqual(snapshot(game), before, "the game is deep-equal before and after");
    });
  });

  test(`${printing} printing: a whole hand is answered in well under a frame`, () => {
    const times = [];
    sweep(makeGame, [21, 22, 23], (game) => {
      for (const seat of game.players) {
        const started = performance.now();
        whyNotPlayableHand(game, seat.id);
        times.push(performance.now() - started);
      }
    });
    assert.ok(times.length > 100, "enough positions were asked about");
    // The average and the 95th percentile, not the single worst ask: a garbage collection or a busy machine can stall
    // any one call.
    const average = times.reduce((sum, time) => sum + time, 0) / times.length;
    const p95 = [...times].sort((a, b) => a - b)[Math.floor(times.length * 0.95)];
    assert.ok(average < 1, `average ${average.toFixed(3)} ms per hand`);
    assert.ok(p95 < 4, `95th percentile ${p95.toFixed(3)} ms per hand`);
  });
}

test("the query is generic: it never names a card", () => {
  const source = readFileSync(new URL("../../engine/why-not.mjs", import.meta.url), "utf8");
  assert.doesNotMatch(source, /DDB-[A-Z]{3}-|PF-[A-Z]\d|catalogId|\.name\b/);
  assert.doesNotMatch(source, /\brng\b|Math\.random/, "no dice");
});
