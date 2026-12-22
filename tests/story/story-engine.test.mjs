// Story Mode v2 engine (engine/story/): determinism and replay, the dice and the one mover, every space kind, events
// and chains, growth, bouts and the chapter's end. Seeded throughout: every test replays the same way every time.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { boutSetup, choiceBlockedReason, createChapterRun, describe, legalActions, replay, runReceipt, step } from "../../engine/story/chapter-run.mjs";
import { autoAction, bandFailures, simulateChapter, simulateMany, simBout } from "../../engine/story/sim.mjs";
import { eventChoice } from "../../engine/story/events.mjs";
import { SPACE_KINDS } from "../../engine/story/board.mjs";
import { stream } from "../../engine/story/streams.mjs";
import { gainXp, levelUpChoice } from "../../engine/story/growth.mjs";
import { demoEnv, testEnv, testRaw } from "../helpers/story-fixtures.mjs";

const DEMO = demoEnv();
const PARRY_1 = { arcId: "arc-parry", chapterId: "parry-1", carry: { seenScenes: ["parry-1.open"] } }; // on the board: the cold open already seen
const TEST = testEnv();
const fresh = (seed = 7, env = TEST) => createChapterRun(env, { arcId: "arc-test", chapterId: "c1", seed });

/** Throws a fixed die result and keeps it: the peg moves exactly `steps` from where it stands. */
function moveBy(env, state, steps) {
  const thrown = { ...state, thrown: { pair: [0, 1], results: [{ die: "d6", steps }, { die: "d6", steps }] } };
  return step(env, thrown, { type: "keep", index: 0 });
}
const at = (state, peg) => ({ ...state, peg });
/** Answers whatever is waiting with the auto policy until the run can roll again (or ends). */
function settle(env, state) {
  let current = state;
  for (let guard = 0; guard < 80 && current.status === "active" && (current.queue.length || current.thrown); guard += 1) {
    current = step(env, current, current.queue[0]?.kind === "bout" ? simBout(env, current) : autoAction(env, current)).state;
  }
  return current;
}

test("named streams are independent and repeatable", () => {
  assert.equal(stream(5, "dice", 0).next(), stream(5, "dice", 0).next());
  assert.notEqual(stream(5, "dice", 0).next(), stream(5, "events", 0).next());
  assert.notEqual(stream(5, "dice", 0).next(), stream(5, "dice", 1).next());
});

test("parry-1 plays to its end from 200 seeds and replays identically from its action log", () => {
  let mismatches = 0;
  for (let seed = 1; seed <= 200; seed += 1) {
    const { start, state, actions } = simulateChapter(DEMO, { ...PARRY_1, seed });
    assert.notEqual(state.status, "active", `seed ${seed} did not finish`);
    if (JSON.stringify(replay(DEMO, start, actions)) !== JSON.stringify(state)) mismatches += 1;
  }
  assert.equal(mismatches, 0);
});

test("step is pure: the state passed in never changes", () => {
  const start = createChapterRun(DEMO, { ...PARRY_1, seed: 3 });
  const before = JSON.stringify(start);
  step(DEMO, start, legalActions(DEMO, start)[0]);
  assert.equal(JSON.stringify(start), before);
});

test("choosing a different event option never changes the dice that follow", () => {
  let compared = 0;
  for (let seed = 1; seed <= 60 && compared < 10; seed += 1) {
    let state = createChapterRun(DEMO, { ...PARRY_1, seed });
    for (let guard = 0; guard < 200 && state.status === "active"; guard += 1) {
      const pending = state.queue[0];
      if (pending?.kind === "choice" && pending.source === "event") {
        const legal = legalActions(DEMO, state).filter(({ option }) => !JSON.stringify(pending.options[option].effects ?? []).match(/dice\.add|"reroll"|"move"|bout\.now/));
        if (legal.length >= 2) {
          const [a, b] = legal.slice(0, 2).map((action) => settle(DEMO, step(DEMO, state, action).state));
          if (a.status === "active" && b.status === "active" && a.tray.length === b.tray.length) {
            const rollA = step(DEMO, a, { type: "roll", pair: [0, 1] }).state;
            const rollB = step(DEMO, b, { type: "roll", pair: [0, 1] }).state;
            assert.deepEqual((rollA.thrown ?? { results: rollA.counters.dice }).results ?? rollA.counters.dice, (rollB.thrown ?? { results: rollB.counters.dice }).results ?? rollB.counters.dice);
            assert.equal(rollA.counters.dice, rollB.counters.dice);
            compared += 1;
          }
          break;
        }
      }
      state = step(DEMO, state, pending?.kind === "bout" ? simBout(DEMO, state) : autoAction(DEMO, state)).state;
    }
  }
  assert.ok(compared >= 5, `compared ${compared} event branches`);
});

test("the simulator keeps every demo chapter in band: 8-12 events, 85% at the gate, no voice over 40%, no perk offered twice, every loss paid", () => {
  for (const [chapterId, chapter] of DEMO.pkg.chapters) {
    if (!chapter.board) continue;
    const summary = simulateMany(DEMO, { arcId: DEMO.pkg.arcOfChapter.get(chapterId), chapterId }, 200);
    assert.deepEqual(bandFailures(summary), [], chapterId);
    assert.ok(summary.events.median >= 8 && summary.events.median <= 12, `${chapterId}: ${summary.events.median} events`);
    assert.ok(summary.reachRate >= 0.85, `${chapterId}: ${summary.reachedGate} of 200 reached the gate`);
    assert.ok(summary.voices.topShare <= 0.4, `${chapterId}: ${summary.voices.top} is ${summary.voices.topShare}`);
    assert.equal(summary.perkRepeats, 0, chapterId);
    assert.equal(summary.thinOffers, 0, chapterId);
    assert.ok(summary.unlockedOffered > 0, `${chapterId}: stronger versions are offered`);
    assert.ok(summary.lost > 0 && summary.wasted === 0, `${chapterId}: ${summary.wasted} of ${summary.lost} losses paid nothing`);
  }
});

test("bandFailures names each miss: too few events, the gate rarely reached, one voice too loud, repeats, a wasted loss", () => {
  const summary = simulateMany(DEMO, PARRY_1, 20);
  const failing = { ...summary, events: { ...summary.events, median: 4 }, reachRate: 0.8, voices: { ...summary.voices, top: "night_book", topShare: 0.5 }, perkRepeats: 2, thinOffers: 1, wasted: 1 };
  const failures = bandFailures(failing).join("\n");
  for (const pattern of [/events median 4/, /80% of runs reached the boss gate/, /50% of the events met are night_book/, /2 perk\(s\) offered twice/, /fewer than two perks/, /1 lost run\(s\) paid no consolation/]) assert.match(failures, pattern);
});

test("roll two, keep one: a pair is thrown on the dice stream, and the kept die moves the peg that far", () => {
  const start = fresh();
  const rolled = step(TEST, start, { type: "roll", pair: [0, 1] }).state;
  assert.equal(rolled.rolls, 1);
  if (rolled.thrown) {
    const keep = legalActions(TEST, rolled).find((action) => action.type === "keep" && action.index === 1 && !action.nudge && !action.pocket);
    const { state, log } = step(TEST, rolled, keep);
    assert.ok(log.some((entry) => entry.kind === "keep"));
    assert.ok(state.passed[state.peg] >= 1);
  }
});

test("equal dice with nothing to pocket, nudge or reroll are kept without a tap", () => {
  const start = { ...fresh(), tokens: { ...fresh().tokens, pocket: 0, reroll: 0 } };
  for (let seed = 1; seed < 400; seed += 1) {
    const { state, log } = step(TEST, { ...start, seed }, { type: "roll", pair: [0, 1] });
    const thrown = log.find((entry) => entry.kind === "throw");
    if (thrown.results[0].steps !== thrown.results[1].steps) continue;
    assert.ok(log.some((entry) => entry.kind === "autoKeep"));
    assert.equal(state.thrown, null);
    const withReroll = step(TEST, { ...start, seed, tokens: { ...start.tokens, reroll: 1 } }, { type: "roll", pair: [0, 1] }).state;
    assert.ok(legalActions(TEST, withReroll).some((action) => action.type === "reroll"), "doubles with a reroll token left are a real choice: keep or reroll");
    return;
  }
  assert.fail("no doubles in 400 seeds");
});

test("pocket, nudge and reroll", () => {
  const start = { ...fresh(), tokens: { ...fresh().tokens, nudge: 1 }, thrown: { pair: [0, 1], results: [{ die: "d6", steps: 2 }, { die: "d6", steps: 5 }] } };
  const kept = step(TEST, start, { type: "keep", index: 0, pocket: true, nudge: 1 }).state;
  assert.deepEqual(kept.pocket, [{ die: "d6", steps: 5 }]);
  assert.equal(kept.tokens.nudge, 0);
  assert.equal(kept.visited.t03 ?? kept.passed.t03, 1, "2 + 1 nudge = 3 spaces");
  const idle = settle(TEST, kept);
  const pocketed = step(TEST, idle, { type: "usePocket", index: 0 }).state;
  assert.equal(pocketed.pocket.length, 0);
  const rerolled = step(TEST, step(TEST, fresh(), { type: "roll", pair: [0, 1] }).state, { type: "reroll" });
  assert.equal(rerolled.state.tokens.reroll, 0);
  assert.equal(rerolled.state.counters.dice, 2);
  assert.throws(() => step(TEST, fresh(), { type: "keep", index: 0 }), /Illegal/);
});

test("a wheel segment can send the peg along the route to the nearest space of a kind", () => {
  const start = { ...fresh(), thrown: { pair: [0, 1], results: [{ die: "wheel", label: "Event", to: { nearest: "event" } }, { die: "d6", steps: 6 }] } };
  const { state } = step(TEST, start, { type: "keep", index: 0 });
  assert.equal(state.peg, "t02");
  assert.equal(state.queue[0].source, "event");
});

test("an open, unseen story stop halts the peg; the scene plays and the move resumes with every pip left", () => {
  const { state, log } = moveBy(TEST, fresh(), 5);
  assert.equal(state.peg, "t03");
  assert.equal(state.queue[0].kind, "scene");
  assert.equal(state.move.remaining, 2);
  assert.ok(log.some((entry) => entry.kind === "halt" && entry.left === 2));
  const resumed = step(TEST, state, { type: "sceneDone", picks: [{ scene: "c1.open", beat: "c", option: 1 }] }).state;
  assert.equal(resumed.peg, "t05", "3 hops before the stop and 2 after it: no pip lost");
  assert.ok(resumed.seenScenes.includes("c1.open") && resumed.seenScenes.includes("c1.b"), "the goto scene is seen too");
  assert.throws(() => step(TEST, state, { type: "sceneDone", picks: [{ scene: "c1.open", beat: "c", option: 9 }] }), /No choice/);
});

test("a crossroads mid-move asks for a branch; a closed door is a wall; a key opens it", () => {
  const before = at(fresh(), "t10");
  const walled = moveBy(TEST, before, 3).state;
  assert.equal(walled.peg, "t13", "the door is shut, so the only way is the ring");
  const keyed = { ...before, flags: ["run.key"] };
  const asked = moveBy(TEST, keyed, 3).state;
  assert.equal(asked.queue[0].kind, "branch");
  assert.deepEqual(asked.queue[0].options, ["t12", "w1"]);
  const branched = step(TEST, asked, { type: "branch", to: "w1" }).state;
  assert.equal(branched.peg, "w2");
});

test("every space kind does what its rule says on landing", () => {
  const landings = {};
  const board = TEST.pkg.chapters.get("c1").board;
  for (const kind of SPACE_KINDS) {
    // A kind no board draws (a Carbon challenge, made by a lap) is tested on a space the lap changed into it.
    const drawn = [...board.tiles.values()].find((entry) => entry.kind === kind && entry.id !== "t00" && entry.id !== "t01");
    const tile = drawn ?? board.tiles.get(kind === "start" ? "t00" : kind === "carbon" ? "t02" : "t01");
    const previous = board.edges.find(([, to]) => to === tile.id)[0];
    let state = at(fresh(), previous);
    if (!drawn && kind === "carbon") state = { ...state, tiles: { [tile.id]: { kind } } };
    if (kind === "door") state = { ...state, flags: ["run.key"], peg: "t11" };
    const result = kind === "door" ? (() => { const asked = moveBy(TEST, state, 1).state; return step(TEST, asked, { type: "branch", to: "w1" }); })() : moveBy(TEST, state, 1);
    landings[kind] = result;
    assert.ok(result.log.some((entry) => entry.kind === "land" && entry.space === kind), `landed on ${kind}`);
  }
  const pending = (kind) => landings[kind].state.queue[0];
  assert.equal(pending("bout").boutKind, "fight");
  assert.equal(pending("elite").boutKind, "elite");
  assert.equal(pending("event").source, "event");
  assert.equal(pending("shop").space, "shop");
  assert.equal(pending("rest").options.length, 3);
  assert.equal(pending("training").space, "training");
  assert.equal(pending("treasure").space, "treasure");
  assert.equal(pending("hazard").options.length, 2);
  assert.equal(pending("shortcut").space, "shortcut");
  assert.equal(pending("carbon").space, "carbon");
  assert.equal(pending("story").kind, "scene");
  assert.equal(landings.crossroads.state.tokens.nudge, 1);
  assert.equal(landings.witness.state.objective.progress, 1);
  assert.ok(landings.key.state.flags.includes("run.key"));
  // Quiet landings (a witness, a door, a closed gate) deal an event instead of a small flat payout.
  for (const kind of ["witness", "door", "boss-gate"]) assert.equal(pending(kind).source, "event", `${kind} deals an event`);
  assert.ok(landings["boss-gate"].log.some((entry) => entry.kind === "gateClosed"));
  assert.ok(landings.start.log.some((entry) => entry.kind === "lap"));
  assert.equal(pending("start").source, "lapBonus");
});

test("passing pays: a hazard's toll, a witness's wave, the Front Desk's lap", () => {
  const start = { ...at(fresh(), "t07"), receipts: 5 };
  const { state, log } = moveBy(TEST, start, 3);
  assert.ok(log.some((entry) => entry.kind === "pass" && entry.at === "t08"));
  assert.equal(state.receipts, 4);
  assert.ok(log.some((entry) => entry.kind === "pass" && entry.at === "t09"));
  const lapped = moveBy(TEST, at(fresh(), "t22"), 3).state;
  assert.equal(lapped.lapsDone, 1);
  assert.equal(lapped.queue[0].source, "lapBonus");
});

test("the shop sells from a stock drawn once, stays open after a purchase, and prices in Receipts", () => {
  const landed = moveBy(TEST, { ...at(fresh(), "t04"), receipts: 30 }, 1).state;
  const shop = landed.queue[0];
  const meal = shop.options.findIndex((option) => option.label === "A hot meal");
  const bought = step(TEST, landed, { type: "choose", option: meal }).state;
  assert.equal(bought.queue[0].space, "shop");
  assert.equal(bought.queue[0].options.length, shop.options.length - 1);
  assert.equal(bought.receipts, 30 - TEST.pkg.rules.shop.heal);
  const broke = moveBy(TEST, { ...at(fresh(), "t04"), receipts: 0 }, 1).state;
  assert.deepEqual(legalActions(TEST, broke).map(({ option }) => broke.queue[0].options[option].label), ["Leave"]);
});

test("a Desk Item purchase needs space and an unowned item, while old purchase logs replay", () => {
  const raw = testRaw();
  raw.package.rules.deskItemCap = 1;
  const env = testEnv(raw);
  const start = { ...at(fresh(7, env), "t04"), receipts: 30, deskItems: ["d-1"] };
  const landed = moveBy(env, start, 1).state;
  const options = landed.queue[0].options;
  const index = options.findIndex((option) => option.deskItem === "d-2");
  const action = { type: "choose", option: index };
  const price = env.pkg.rules.shop.deskItem;
  assert.ok(index >= 0, "the original offer keeps its stock index");
  assert.equal(choiceBlockedReason(env, landed, options[index]), "desk-items-full");
  assert.ok(!legalActions(env, landed).some((choice) => choice.option === index));
  assert.throws(() => step(env, landed, action), /Illegal action/);
  assert.equal(landed.receipts, 30);
  const alreadyOwned = { ...landed, deskItems: ["d-2"] };
  assert.equal(choiceBlockedReason(env, alreadyOwned, options[index]), "desk-item-owned");
  assert.throws(() => step(env, alreadyOwned, action), /Illegal action/);
  const legacy = replay(env, landed, [action]);
  assert.equal(legacy.receipts, 30 - price);
  assert.deepEqual(legacy.deskItems, ["d-1"]);
  const withRoom = { ...landed, deskItems: [] };
  assert.equal(choiceBlockedReason(env, withRoom, options[index]), null);
  const bought = step(env, withRoom, action).state;
  assert.equal(bought.receipts, 30 - price);
  assert.deepEqual(bought.deskItems, ["d-2"]);
});

test("a purchase that asks for a card (shred, copy) asks first; the shop opens again after", () => {
  const landed = moveBy(TEST, { ...at(fresh(), "t04"), receipts: 30 }, 1).state;
  const shred = landed.queue[0].options.findIndex((option) => option.label === "Shred a card");
  const after = step(TEST, landed, { type: "choose", option: shred }).state;
  assert.deepEqual(after.queue.map((pending) => pending.title), ["Remove a card", "Surplus Supply"]);
});

test("a bout an event starts gets an opponent from the chapter and settles next-bout IOUs first", () => {
  const start = { ...fresh(), ious: [{ effects: [{ kind: "xp", amount: 1 }], dueAt: "nextBout", label: "Owed" }] };
  const event = { kind: "choice", source: "event", event: "c1-e1", title: "Spar", options: [{ label: "Spar", effects: [{ kind: "bout.now", bout: "carbon" }] }, { label: "Walk away", walkAway: true }] };
  const { state, log } = step(TEST, { ...start, queue: [event] }, { type: "choose", option: 0 });
  assert.equal(state.queue[0].kind, "bout");
  assert.equal(state.queue[0].opponentId, "DDB-CHR-CORE-012");
  assert.equal(boutSetup(TEST, state).opponentId, "DDB-CHR-CORE-012");
  assert.ok(log.some((entry) => entry.kind === "iouDue"));
  const demo = simulateMany(DEMO, PARRY_1, 200);
  assert.equal(demo.badOpponents, 0, "no bout in 200 demo runs lacks an opponent");
});

test("an event that names its sparring partner fights that fighter, not one of the chapter's carbons", () => {
  const env = demoEnv();
  const events = JSON.parse(readFileSync("content/story/packages/act-one-invoices/chapters/ch-036-1/events.json", "utf8"));
  const knocks = events.find((event) => event.id === "ch-036-1-c11-davey-knocks");
  const spar = knocks.options.findIndex((option) => option.effects?.some((effect) => effect.kind === "bout.now"));
  const run = createChapterRun(env, { arcId: "arc-036", chapterId: "ch-036-1", seed: 1 });
  const choice = { kind: "choice", source: "event", event: knocks.id, title: knocks.title, options: knocks.options };
  const { state } = step(env, { ...run, queue: [choice] }, { type: "choose", option: spar });
  assert.equal(state.queue[0].kind, "bout");
  assert.equal(state.queue[0].opponentId, "DDB-CHR-CORE-040", "“Spar Davey” fights Davey");
  assert.equal(boutSetup(env, state).opponentId, "DDB-CHR-CORE-040");
});

test("the shortcut tube jumps to its exit for its price", () => {
  const landed = moveBy(TEST, { ...at(fresh(), "t14"), receipts: 5 }, 1).state;
  const { state } = step(TEST, landed, { type: "choose", option: 0 });
  assert.equal(state.peg, "w3");
  assert.equal(state.receipts, 2);
});

test("the boss gate opens after the story stops and two laps, stops the peg, and the boss ends the chapter", () => {
  const ready = { ...at(fresh(), "t23"), lapsDone: 1, seenScenes: ["c1.open", "c1.pre"] };
  const { state } = moveBy(TEST, ready, 6);
  assert.equal(state.lapsDone, 2);
  const answered = step(TEST, state, autoAction(TEST, state)).state;
  assert.equal(answered.peg, "t01", "the open gate is a forced stop, whatever pips are left");
  assert.equal(answered.queue[0].kind, "scene");
  const atBoss = step(TEST, answered, { type: "sceneDone" }).state;
  const setup = boutSetup(TEST, atBoss);
  assert.equal(setup.kind, "boss");
  assert.equal(setup.opponentId, "DDB-CHR-CORE-014");
  assert.equal(setup.protagonistId, "DDB-CHR-CORE-001");
  assert.equal(setup.difficulty, "certified");
  assert.equal(setup.seats[0].hp, atBoss.hp);
  const lost = step(TEST, atBoss, { type: "boutResult", won: false, hpAfter: 0 }).state;
  assert.equal(lost.queue[0].source, "bossLoss");
  const retry = step(TEST, lost, { type: "choose", option: 0 }).state;
  assert.equal(retry.queue[0].attempt, 1);
  assert.equal(retry.hp, Math.ceil(retry.maxHp / 2));
  const won = step(TEST, retry, { type: "boutResult", won: true, hpAfter: 4 }).state;
  assert.equal(won.status, "won");
  assert.deepEqual(legalActions(TEST, won), []);
  assert.equal(runReceipt(TEST, won).status, "won");
});

test("a Spare Uniform boss retry is the same fight going on: the boss keeps the damage dealt before the knockout", () => {
  const ready = { ...at(fresh(), "t23"), lapsDone: 1, seenScenes: ["c1.open", "c1.pre"] };
  const { state } = moveBy(TEST, ready, 6);
  const answered = step(TEST, state, autoAction(TEST, state)).state;
  const atBoss = step(TEST, answered, { type: "sceneDone" }).state;
  const full = boutSetup(TEST, atBoss).opponentHp;
  assert.ok(full > 9);
  const lost = step(TEST, atBoss, { type: "boutResult", won: false, hpAfter: 0, opponentHpAfter: 9 }).state;
  assert.match(lost.queue[0].text, /boss keeps the damage/);
  const { state: retry, log } = step(TEST, lost, { type: "choose", option: 0 });
  assert.equal(retry.hp, Math.ceil(retry.maxHp / 2), "back up at half HP, as before");
  const setup = boutSetup(TEST, retry);
  assert.equal(setup.opponentHp, 9, "the retry's opponent HP is their HP at the knockout");
  assert.equal(setup.opponentMaxHp, full);
  assert.deepEqual(setup.seats[1], { hp: 9, maxHp: full });
  assert.deepEqual(log.find((entry) => entry.kind === "spareUniform"), { kind: "spareUniform", hp: retry.hp, opponentHp: 9 });
  // The same log replays to the same retry; a log from before the rule (no opponentHpAfter) still retries at full HP.
  assert.deepEqual(boutSetup(TEST, step(TEST, step(TEST, atBoss, { type: "boutResult", won: false, hpAfter: 0, opponentHpAfter: 9 }).state, { type: "choose", option: 0 }).state), setup);
  const older = step(TEST, step(TEST, atBoss, { type: "boutResult", won: false, hpAfter: 0 }).state, { type: "choose", option: 0 }).state;
  assert.deepEqual(boutSetup(TEST, older).seats[1], { hp: full, maxHp: full });
  // A knockout that left the boss at 0 (a double knockout) brings it back at 1, never more than full.
  const double = step(TEST, step(TEST, atBoss, { type: "boutResult", won: false, hpAfter: 0, opponentHpAfter: 0 }).state, { type: "choose", option: 0 }).state;
  assert.equal(boutSetup(TEST, double).seats[1].hp, 1);
  assert.throws(() => step(TEST, atBoss, { type: "boutResult", won: false, hpAfter: 0, opponentHpAfter: 2.5 }), /opponentHpAfter/);
});

test("a fight pays XP and Receipts and heals half the HP it cost; a loss spends a Spare Uniform, then ends the run", () => {
  const atFight = moveBy(TEST, at(fresh(), "t03"), 1).state;
  const won = step(TEST, atFight, { type: "boutResult", won: true, hpAfter: 15 }).state;
  assert.equal(won.hp, 20);
  assert.equal(won.xp, TEST.pkg.rules.xp.fight);
  assert.throws(() => step(TEST, atFight, { type: "boutResult", won: true, hpAfter: 15, how: "quick" }) && step(TEST, moveBy(TEST, at(fresh(), "t11"), 1).state, { type: "boutResult", won: true, hpAfter: 15, how: "quick" }), /quick-filed/);
  const spare = step(TEST, atFight, { type: "boutResult", won: false, hpAfter: 0 }).state;
  assert.equal(spare.status, "active");
  assert.equal(spare.tokens.spareUniform, 0);
  const atSecond = moveBy(TEST, at(spare, "t21"), 1).state;
  assert.equal(step(TEST, atSecond, { type: "boutResult", won: false, hpAfter: 0 }).state.status, "lost");
});

test("next-bout adjustments, curses and perks reach the bout setup as engine positions", () => {
  let state = { ...at(fresh(), "t03"), curses: ["inky"], modifiers: { ...fresh().modifiers, boutFocus: 2, opponentHp: 3 }, deck: { added: ["DDB-KAT-CORE-001"], removed: [] } };
  state.boutNext.you.focus = 1;
  state.boutNext.opponent.hp = -2;
  state = moveBy(TEST, state, 1).state;
  const setup = boutSetup(TEST, state);
  assert.equal(setup.seats[0].focus, 2, "1 + 2 - 1 (inky)");
  assert.deepEqual(setup.seats[0].deck, ["DDB-KAT-CORE-001"]);
  assert.equal(setup.seats[1].hp, TEST.pkg.rules.scaling.fight - 2 - 3);
});

test("level-ups: thresholds queue a pick of three perks, at least two bout-relevant, and one reroll of the offer", () => {
  const state = structuredClone(fresh());
  gainXp(TEST, state, 21, []);
  assert.equal(state.level, 2);
  const offer = state.queue[0];
  assert.equal(offer.source, "levelUp");
  const perks = offer.options.filter((option) => option.perk);
  assert.equal(perks.length, 3);
  assert.ok(perks.filter((option) => !option.board).length >= 2);
  const rerolled = step(TEST, state, { type: "choose", option: offer.options.findIndex((option) => option.internal === "rerollOffer") }).state;
  assert.equal(rerolled.tokens.offerRerolls, 0);
  assert.ok(!rerolled.queue[0].options.some((option) => option.internal === "rerollOffer"));
  const picked = step(TEST, rerolled, { type: "choose", option: 0 }).state;
  assert.equal(picked.perks.length, 1);
});

test("two level-ups at once share the chapter's one offer reroll: once spent, the second offer's reroll is not legal", () => {
  const state = structuredClone(fresh());
  gainXp(TEST, state, TEST.pkg.rules.levels[1], []);
  assert.deepEqual(state.queue.map((pending) => pending.source), ["levelUp", "levelUp"], "two thresholds crossed at once");
  const rerollOf = (run) => run.queue[0].options.findIndex((option) => option.internal === "rerollOffer");
  const rerolled = step(TEST, state, { type: "choose", option: rerollOf(state) }).state;
  const picked = step(TEST, rerolled, { type: "choose", option: 0 }).state;
  assert.equal(picked.tokens.offerRerolls, 0);
  const second = rerollOf(picked);
  assert.ok(second === -1 || !legalActions(TEST, picked).some((action) => action.option === second), "no reroll left to take");
  assert.throws(() => step(TEST, picked, { type: "choose", option: second }));
});

test("quiet landings pay their old flat payout when the package's rules leave them out", () => {
  const raw = testRaw();
  raw.package.rules = { eventLandings: [] };
  const env = testEnv(raw);
  const witness = moveBy(env, at(createChapterRun(env, { arcId: "arc-test", chapterId: "c1", seed: 7 }), "t08"), 1).state;
  assert.equal(witness.boutNext.you.focus, 1);
  assert.equal(witness.queue.length, 0);
});

test("a noticeboard deals an event as the peg passes it; the move resumes with every pip left", () => {
  const raw = testRaw();
  raw.chapters[0].board.tiles.find((tile) => tile.id === "t05").passing = [{ kind: "event.draw" }];
  const env = testEnv(raw);
  const { state, log } = moveBy(env, at(createChapterRun(env, { arcId: "arc-test", chapterId: "c1", seed: 7 }), "t04"), 3);
  assert.equal(state.peg, "t05");
  assert.equal(state.queue[0].source, "event");
  assert.equal(state.move.remaining, 2);
  assert.ok(log.some((entry) => entry.kind === "pass" && entry.at === "t05"));
  assert.ok(describe(env, state).spaces.find((space) => space.id === "t05").dealsOnPass);
  const resumed = step(env, state, { type: "choose", option: 0 }).state;
  assert.equal(resumed.peg, "t07");
  assert.equal(resumed.queue[0].space, "treasure", "the move ends where the pips say");
  assert.equal(resumed.eventsSeen.length, 1);
});

test("an event dealt on passing that moves the peg adds its steps to the pips left, never drops them", () => {
  const raw = testRaw();
  raw.chapters[0].board.tiles.find((tile) => tile.id === "t05").passing = [{ kind: "event.draw" }];
  const env = testEnv(raw);
  const { state } = moveBy(env, at(createChapterRun(env, { arcId: "arc-test", chapterId: "c1", seed: 7 }), "t04"), 3);
  const dealt = structuredClone(state);
  dealt.queue[0] = { ...dealt.queue[0], options: [{ label: "Hurry on two spaces", effects: [{ kind: "move", steps: 2 }] }] };
  const resumed = step(env, dealt, { type: "choose", option: 0 }).state;
  assert.equal(resumed.peg, "t09", "2 pips left plus 2 more");
});

test("level-ups never offer a perk twice in a chapter, and open upgrades, synergies and Masteries as a fourth option", () => {
  const state = structuredClone(createChapterRun(DEMO, { ...PARRY_1, seed: 9 }));
  state.tokens.offerRerolls = 0;
  const offered = [];
  for (let level = 0; level < 7; level += 1) {
    gainXp(DEMO, state, DEMO.pkg.rules.levels[state.level] - state.xp, []);
    const offer = state.queue.shift();
    const perks = offer.options.filter((option) => option.perk);
    assert.ok(perks.filter((option) => !option.unlocked && !option.board).length >= 2, `level ${state.level}: two of the three help in the fight`);
    offered.push(...perks.map((option) => option.perk));
    const pick = perks.find((option) => !option.board);
    state.perks.push(pick.perk);
  }
  assert.equal(new Set(offered).size, offered.length, "no perk offered twice");
  assert.ok(DEMO.pkg.perks.size >= 40);

  const built = structuredClone(createChapterRun(DEMO, { ...PARRY_1, seed: 9 }));
  built.level = 3;
  built.perks = ["perk-pep-talk", "perk-scouting-report"];
  const kinds = new Set();
  // Pep Talk and Scouting Report open two upgrades, their synergy (Game Plan) and the Focus Mastery: one a level-up.
  for (let draw = 0; draw < 4; draw += 1) {
    const offer = levelUpChoice(DEMO, built);
    const extra = offer.options.filter((option) => option.unlocked);
    assert.equal(extra.length, 1, "one stronger version, guaranteed");
    kinds.add(extra[0].unlocked);
  }
  assert.deepEqual([...kinds].sort(), ["mastery", "synergy", "upgrade"]);
  assert.equal(levelUpChoice(DEMO, built).options.filter((option) => option.unlocked).length, 0, "each is offered once");
});

test("a lost run ends with its consolation on the receipt: a head start, a shard and the chapter's Torn Page", () => {
  const state = { ...createChapterRun(DEMO, { ...PARRY_1, seed: 5 }), xp: 40 };
  state.tokens = { ...state.tokens, spareUniform: 0 };
  state.queue = [{ kind: "bout", boutKind: "fight", tile: "t04", attempt: 0, opponentId: "DDB-CHR-CORE-012" }];
  const { state: lost, log } = step(DEMO, state, { type: "boutResult", won: false, hpAfter: 0 });
  assert.equal(lost.status, "lost");
  assert.deepEqual(runReceipt(DEMO, lost).consolation, { run: `${lost.seed}:${lost.actions}`, xp: 10, spareUniforms: 0, shard: { material: "gold-star", amount: 1 }, tornPage: DEMO.pkg.chapters.get("parry-1").consolation.tornPage });
  assert.ok(log.some((entry) => entry.kind === "consolation"));
});

test("events: chains are dealt when due, nothing repeats in a chapter, and an empty deck deals a quiet corridor", () => {
  let state = fresh();
  const seen = [];
  for (let draw = 0; draw < 8; draw += 1) {
    state = moveBy(TEST, at(state, "t01"), 1).state;
    const pending = state.queue[0];
    seen.push(pending.event);
    state = step(TEST, state, { type: "choose", option: Math.max(0, pending.options.findIndex((option) => option.label === "Take 2 XP")) }).state;
    state = settle(TEST, state);
  }
  const dealt = seen.filter((id) => id !== "quiet-corridor");
  assert.equal(new Set(dealt).size, dealt.length);
  assert.ok(seen.includes("quiet-corridor"));
  assert.ok(!seen.includes("c1-e3") || seen.indexOf("c1-e3") > seen.indexOf("c1-e2"), "a chain follows its parent");
});

test("every event in the demo package resolves, option by option, without breaking the run", () => {
  for (const [id, event] of DEMO.pkg.events) {
    const chapterId = event.pool.startsWith("chapter:") ? event.pool.slice(8) : "parry-1";
    const arcId = DEMO.pkg.arcOfChapter.get(chapterId);
    const base = { ...createChapterRun(DEMO, { arcId, chapterId, seed: 11 }), receipts: 40, protagonistTags: ["domestic", "kitchen", "bargain-hunter"] };
    const choice = eventChoice(DEMO, base, event);
    choice.options.forEach((option, index) => {
      const state = { ...base, queue: [choice] };
      let after;
      assert.doesNotThrow(() => { after = settle(DEMO, step(DEMO, state, { type: "choose", option: index }).state); }, `${id} option ${index}`);
      assert.ok(after.hp >= 1, `${id} option ${index} left the run with HP`);
    });
  }
});

test("describe and legalActions tell the app everything: the strip, the gate text, the spaces, the pending decision", () => {
  const view = describe(TEST, fresh());
  assert.equal(view.strip.lap, 1);
  assert.match(view.gate.text, /^Gate closed: 2 story stops and 2 laps to go\.$/);
  assert.equal(view.spaces.length, 28);
  assert.equal(view.canRoll, true);
  assert.deepEqual(legalActions(TEST, fresh()).map((action) => action.type), ["roll"]);
});

test("no engine/story file names a card, fighter, chapter or story ID", () => {
  for (const name of readdirSync("engine/story")) {
    const text = readFileSync(`engine/story/${name}`, "utf8");
    assert.doesNotMatch(text, /DDB-[A-Z]{3}-|EVT-\d|parry|bento|arc-|act-one|gold-star/i, name);
  }
});
