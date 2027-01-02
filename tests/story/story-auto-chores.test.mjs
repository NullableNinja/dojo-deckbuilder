// "Auto plays the game, you read the story" (lead, Dec 22, owner priority B): with Auto-continue on, Auto takes the
// gameplay stops by the published policy (engine/story/sim.mjs autoChoreStep) and leaves the story to the player. Every
// decision kind is walked on seeded chapters of the demo package: a gameplay choice, a crossroads and a pair of build dice
// get Auto's move (legal, and the policy's own); a scene or an event gets none, with Auto's recommendation for an event.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { demoEnv, testEnv, testRaw } from "../helpers/story-fixtures.mjs";
import { createChapterRun, legalActions, step } from "../../engine/story/chapter-run.mjs";
import { autoAction, autoChoreStep, autoPlayStep, recommendedOption, routineEvent, simBout } from "../../engine/story/sim.mjs";

const ENV = demoEnv();
const isLegal = (env, state, action) => legalActions(env, state).some((legal) => JSON.stringify(legal) === JSON.stringify(action));

/** A chapter played as the owner plays on Auto: Auto takes what it may, the player answers scenes and events. */
function playOnAuto(env, { arcId, chapterId, seed }, visit) {
  let state = createChapterRun(env, { arcId, chapterId, seed });
  for (let guard = 0; guard < 1500 && state.status === "active"; guard += 1) {
    const pending = state.queue[0];
    if (pending?.kind === "bout") { state = step(env, state, simBout(env, state)).state; continue; }
    const auto = autoPlayStep(env, state, { steer: true }) ?? autoChoreStep(env, state);
    visit(state, pending, auto);
    state = step(env, state, auto?.action ?? autoAction(env, state)).state;
  }
  return state;
}

const CHAPTERS = [...ENV.pkg.arcs.values()].filter((arc) => arc.act === "I").map((arc) => ({ arcId: arc.id, chapterId: arc.chapters[0] }));

test("Auto-continue takes every gameplay stop by the published policy, and leaves scenes and events to the player", () => {
  const taken = new Set(); const left = new Set();
  for (const chapter of CHAPTERS) for (const seed of [1, 2, 3]) {
    playOnAuto(ENV, { ...chapter, seed }, (state, pending, auto) => {
      if (!pending) return;
      const kind = pending.kind === "choice" ? `choice:${pending.source}` : pending.kind;
      if (pending.kind === "scene" || pending.source === "event") {
        assert.equal(autoChoreStep(ENV, state), null, `${kind} stays with the player`);
        left.add(kind);
        return;
      }
      assert.ok(auto, `${kind} is Auto's`);
      assert.ok(isLegal(ENV, state, auto.action), `${kind}: a legal move`);
      assert.deepEqual(auto.action, autoAction(ENV, state), `${kind}: the published policy's own pick`);
      assert.equal(auto.chore.kind, pending.kind);
      taken.add(kind);
    });
  }
  for (const kind of ["choice:levelUp", "choice:space", "choice:lapBonus", "branch"]) assert.ok(taken.has(kind), `met and took ${kind}`);
  for (const kind of ["scene", "choice:event"]) assert.ok(left.has(kind), `met and left ${kind}`);
});

test("an event shows Auto's recommendation to pre-select: a legal option, the policy's own", () => {
  let seen = 0;
  for (const chapter of CHAPTERS) playOnAuto(ENV, { ...chapter, seed: 4 }, (state, pending) => {
    if (pending?.source !== "event") return;
    const option = recommendedOption(ENV, state);
    assert.ok(isLegal(ENV, state, { type: "choose", option }), "a legal answer");
    assert.equal(option, autoAction(ENV, state).option);
    seen += 1;
  });
  assert.ok(seen > 0);
  const board = createChapterRun(ENV, { arcId: "arc-parry", chapterId: "parry-1", seed: 4, carry: { seenScenes: ["parry-1.open"] } });
  assert.equal(board.queue.length, 0, "a board with nothing waiting");
  assert.equal(recommendedOption(ENV, board), null, "no choice, no recommendation");
});

test("with build dice in the tray, Auto-continue throws the pair the policy rates best (Auto-roll alone still waits)", () => {
  const raw = testRaw();
  raw.dice = [{ id: "slow", name: "Slow die", faces: [1, 1, 2, 2, 3, 3] }];
  const env = testEnv(raw);
  const built = createChapterRun(env, { arcId: "arc-test", chapterId: "c1", seed: 2, carry: { dice: ["slow"] } });
  assert.equal(autoPlayStep(env, built, { steer: true }), null, "Auto-roll alone leaves the pick to the player");
  const auto = autoChoreStep(env, built);
  assert.equal(auto.chore.kind, "pair");
  assert.equal(auto.action.type, "roll");
  assert.ok(isLegal(env, built, auto.action));
  assert.deepEqual(auto.action, autoAction(env, built), "pairScore's pick");
  assert.deepEqual(auto.chore.pair, auto.action.pair);
});

test("on Auto the player is asked only for the story: a whole chapter's stops are its scenes and events", () => {
  for (const chapter of CHAPTERS) {
    const stops = new Set();
    const state = playOnAuto(ENV, { ...chapter, seed: 6 }, (state, pending, auto) => { if (!auto && !(pending?.kind === "bout")) stops.add(pending ? (pending.kind === "choice" ? `choice:${pending.source}` : pending.kind) : "board"); });
    assert.notEqual(state.status, "active", `${chapter.chapterId} played to its end`);
    for (const stop of stops) assert.ok(stop === "scene" || stop === "choice:event", `${chapter.chapterId}: stopped for ${stop}`);
  }
});

test("the board plays Auto's chores only with Auto-continue on, says what it took, and marks Auto's answer in an event", () => {
  const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
  const play = read("app/story/story-play.tsx");
  assert.match(play, /const played = decision\.kind === "roll" \|\| decision\.kind === "keep" \? autoPlayStep\(env, state, \{ steer: prefs\.autoSteer \}\) : null;\s*if \(played \|\| !prefs\.autoFight\) return played;\s*return autoChoreStep\(env, state, \{ events: prefs\.autoEvents, decides: decidesOn\(prefs\.autoPreset\) \}\)/, "Auto-roll and Auto-path as before; the chores only on Auto-continue");
  assert.match(play, /const autoNext = prefs\.autoRoll && sheetsOpen && !peek && !autoHeld && !mapExpanded \? autoStepFor\(env, run\.state, decision, prefs\) : null;/, "the same gates as Auto-roll: an open sheet, no peek, no hold");
  assert.match(play, /if \(chore\.kind === "pair"\) return `Auto took: \$\{chore\.pair\.map\(names\.tray\)\.join\(" \+ "\)\}`;/);
  assert.match(play, /if \(chore\.kind === "branch"\) return `Auto took the way to \$\{names\.space\(chore\.to\)\}`;/);
  assert.match(play, /recommended=\{prefs\.autoFight && decision\.pending\.source === "event" \? recommendedOption\(env, run\.state\) : null\}/, "an event marks Auto's answer only on Auto-continue");
  const sheet = read("app/story/story-sheet.tsx");
  assert.match(sheet, /autoFocus=\{recommended === null \? !cards\.length && at === 0 : index === recommended\} recommended=\{index === recommended\}/, "Auto's answer takes focus: one tap (or Enter) agrees");
  assert.match(sheet, /\{recommended && <span className="saga-option-auto">Auto's pick<\/span>\}/, "named in words, not by colour alone");
  assert.match(sheet, /\(ref\.current\?\.querySelector<HTMLElement>\("\[data-autofocus\]"\) \?\? ref\.current\?\.querySelector<HTMLElement>\("button:not\(\[disabled\]\)"\)\)\?\.focus\(\)/, "the sheet focuses the marked option even when it is not the first button (Codex review)");
});

test("the dock says a pick once when the pick IS the gain: 'Auto took: +10 XP', not '… · +10 XP'", async () => {
  const { besideAutoLine } = await import("../../app/story/auto-took.ts");
  assert.deepEqual(besideAutoLine(["Auto took: +10 XP"], ["+10 XP", "Lap 2 of 3"]), ["Auto took: +10 XP", "Lap 2 of 3"]);
  assert.deepEqual(besideAutoLine(["Auto took: Knee Pads"], ["+2 Receipts"]), ["Auto took: Knee Pads", "+2 Receipts"], "a different gain stays");
  assert.deepEqual(besideAutoLine([], ["+10 XP"]), ["+10 XP"]);
});

test("a stop Auto takes never mounts its sheet: no dialog opens and shuts under a screen reader, the polite line says it", () => {
  const play = readFileSync(new URL("../../app/story/story-play.tsx", import.meta.url), "utf8");
  assert.match(play, /const choreSheets = sheetsOpen && !autoNext\?\.chore;/);
  for (const kind of ["choice", "levelUp", "branch"]) assert.match(play, new RegExp(`\\{choreSheets && decision\\.kind === "${kind}" && <`), kind);
  assert.match(play, /<p className="sr-only" aria-live="polite">\{notes\.join\(" · "\)\}<\/p>/, "the ticker's words go to a polite line, also while a sheet hides the ticker");
});

test("after a boss knockdown the loss scene plays for the player; then Auto takes the Spare Uniform choice (lead, Dec 22)", () => {
  const chapter = ENV.pkg.chapters.get("parry-1");
  const state = createChapterRun(ENV, { arcId: "arc-parry", chapterId: "parry-1", seed: 55, carry: { seenScenes: ["parry-1.open"], outcomeScenes: true } });
  state.tokens.spareUniform = 1;
  state.queue = [{ kind: "bout", boutKind: "boss", tile: chapter.board.bossGate, opponentId: chapter.bouts.boss.opponentId, attempt: 0 }];
  const knocked = step(ENV, state, { type: "boutResult", won: false, hpAfter: 0, opponentHpAfter: 6 }).state;
  assert.equal(knocked.queue[0].kind, "scene", "the knockdown scene comes first");
  assert.equal(knocked.queue[0].scene, chapter.bouts.boss.onLoss);
  assert.equal(autoChoreStep(ENV, knocked), null, "Auto never takes a scene");
  const choosing = step(ENV, knocked, { type: "sceneDone", picks: [] }).state;
  assert.equal(choosing.queue[0].source, "bossLoss");
  const auto = autoChoreStep(ENV, choosing);
  assert.deepEqual(auto?.action, autoAction(ENV, choosing), "a gameplay choice: Auto takes it by the published policy");
});

// "Auto answers events too" (lead, Dec 22): opt-in, off by default. Only a routine event, judged by an ALLOW-LIST of
// effect kinds known to be harmless, each with its own condition (lead's review of #528): a gain of XP, Receipts, HP, max
// HP, Focus or a token; a modifier that helps; a next-bout edge for you or against the opponent; a Desk Item that is
// not a liability; a reveal, a cleared curse, goal progress. Any other kind (a random move, a planted hazard, a shut
// shop, a flag, a fight now, a kind added later) and any gamble keeps the event with the player. Never by an event's id.
const routineOf = (options) => routineEvent(ENV, { kind: "choice", source: "event", options });
const one = (effect) => routineOf([{ label: "x", effects: [effect] }]);

test("a routine event offers only known-harmless effects; anything else, a new kind included, stays with the player", () => {
  assert.equal(routineOf([{ label: "+10 XP", effects: [{ kind: "xp", amount: 10 }] }, { label: "Walk away", walkAway: true }]), true);
  for (const kind of ["xp", "receipts", "hp", "maxHp", "focus"]) { assert.equal(one({ kind, amount: 2 }), true, kind); assert.equal(one({ kind, amount: -2 }), false, `${kind} cost`); }
  assert.equal(one({ kind: "token.add", token: "nudge", amount: 1 }), true);
  assert.equal(one({ kind: "token.add", token: "nudge", amount: -1 }), false, "a token taken away");
  assert.equal(one({ kind: "modifier", stat: "xpBonus", amount: 1 }), true);
  assert.equal(one({ kind: "modifier", stat: "xpBonus", amount: -1 }), false);
  assert.equal(one({ kind: "modifier", stat: "opponentHp", amount: -2 }), true, "opponent HP down helps");
  assert.equal(one({ kind: "modifier", stat: "opponentHp", amount: 2 }), false);
  assert.equal(one({ kind: "bout.next", seat: "you", hp: 3 }), true);
  assert.equal(one({ kind: "bout.next", seat: "you", focus: -1 }), false);
  assert.equal(one({ kind: "bout.next", seat: "opponent", hp: -3 }), true);
  assert.equal(one({ kind: "bout.next", seat: "opponent", hp: 3 }), false);
  assert.equal(one({ kind: "deskItem.add" }), true, "a random Desk Item, never a liability");
  assert.equal(one({ kind: "deskItem.add", liability: true }), false);
  const liability = [...ENV.pkg.deskItems.values()].find((item) => item.liability);
  if (liability) assert.equal(one({ kind: "deskItem.add", id: liability.id }), false, "a named liability");
  for (const kind of ["board.reveal", "curse.clear", "objective.progress"]) assert.equal(one({ kind }), true, kind);
  for (const kind of ["move", "board.plant", "board.state", "board.swap", "board.door", "card.remove", "card.add", "curse.add", "flag.set", "flag.clear", "iou", "bout.now", "event.next", "a-kind-added-later"]) assert.equal(one({ kind }), false, kind);
  assert.equal(routineOf([{ label: "Spin", gamble: [{ share: 1, effects: [{ kind: "xp", amount: 5 }] }] }]), false, "a gamble");
  assert.equal(routineOf([{ label: "Ask", effects: [], then: { options: [{ label: "Promise", effects: [{ kind: "flag.set", flag: "arc.promised" }] }] } }]), false, "a follow-up that marks the story");
  assert.equal(routineOf([{ label: "Ask", effects: [], then: { options: [{ label: "Nod", effects: [{ kind: "xp", amount: 2 }] }] } }]), true);
  assert.equal(routineEvent(ENV, { kind: "choice", source: "levelUp", options: [] }), false, "events only");
});

test("events whose gain hides a hazard, a shut shop or a random ride stay with the player (lead's review of #528)", () => {
  for (const id of ["g16-overtime-slip", "g03-snack-fu-change", "g15-elevator"]) {
    const event = ENV.pkg.events.get(id);
    assert.ok(event, id);
    assert.equal(routineEvent(ENV, { kind: "choice", source: "event", options: event.options }), false, id);
  }
});

test("of the package's events, the routine ones are the plain gains (a count to watch, not a target)", () => {
  const events = [...ENV.pkg.events.values()];
  const routine = events.filter((event) => routineEvent(ENV, { kind: "choice", source: "event", options: event.options }));
  assert.ok(routine.length > 0 && routine.length < events.length, `${routine.length} of ${events.length}`);
});

test("with events on, Auto takes a routine event by the policy and leaves every other event; off, it takes none", () => {
  let routine = 0; let kept = 0;
  for (const chapter of CHAPTERS) for (const seed of [1, 2, 3]) {
    playOnAuto(ENV, { ...chapter, seed }, (state, pending) => {
      if (pending?.kind !== "choice" || pending.source !== "event") return;
      assert.equal(autoChoreStep(ENV, state), null, "off by default");
      const auto = autoChoreStep(ENV, state, { events: true });
      if (routineEvent(ENV, pending)) {
        routine += 1;
        assert.deepEqual(auto?.action, autoAction(ENV, state));
        assert.deepEqual(auto.chore, { kind: "choice", source: "event", option: auto.action.option });
      } else { kept += 1; assert.equal(auto, null, "a costly or story-marking event stays with the player"); }
    });
  }
  assert.ok(routine > 0 && kept > 0, `both kinds walked (${routine} routine, ${kept} kept)`);
});
