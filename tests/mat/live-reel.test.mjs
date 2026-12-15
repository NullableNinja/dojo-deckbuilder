// The live reel's words and beats (docs/auto-battle-reel-plan.md §3.2, §3.9): each paced step becomes the same beats the
// Ladder's reel plays, read from the session's own events; a step without a strike is told in the third person; and a
// screen reader hears the key moments only, never every action.
import assert from "node:assert/strict";
import test from "node:test";
import { EngineSession } from "../../app/mat/engine-session.ts";
import { clashData } from "../../app/mat/clash-engine.ts";
import { chipName, keyMoments, liveBeats, NOTHING_TOLD, stageHp, stagePair } from "../../app/mat/live-reel.ts";
import { LiveBout } from "../../app/mat/live-bout.ts";

EngineSession.cardPoolSource = () => null;
EngineSession.careerSource = () => false;
const fighters = clashData().cards.filter((card) => card.cardType === "Character").map((card) => card.catalogId);

function autoMatch(seed) {
  const session = new EngineSession({ mode: "quick-duel", seed, fighters: [fighters[seed % 20], fighters[(seed + 7) % 20]], humanSeats: [0], rulesVersion: "test", difficulty: "certified", table: { tempo: true, locations: true } });
  session.setController(0, { kind: "auto", style: "offensive" });
  return session;
}

test("every strike of a bout appears once, in order, as a beat of the step that made it, with the game's damage", () => {
  for (const seed of [11, 23, 47]) {
    const session = autoMatch(seed);
    const pair = stagePair(session.game, 0);
    const beats = [];
    for (let guard = 0; guard < 4000 && !session.over; guard += 1) {
      const from = session.game.events.length;
      const before = stageHp(session.game, pair);
      session.stepBots({ pace: "decision" });
      beats.push(...liveBeats({ events: session.game.events, from, pair, before, after: stageHp(session.game, pair) }));
    }
    assert.ok(session.over, `seed ${seed} finished`);
    const strikes = session.game.events.map((event, at) => ({ event, at })).filter(({ event }) => event.type === "attack");
    const shown = beats.filter((beat) => beat.kind === "attack");
    assert.deepEqual(shown.map((beat) => beat.at), strikes.map(({ at }) => at));
    assert.deepEqual(shown.map((beat) => beat.damage), strikes.map(({ event }) => Math.max(0, Number(event.damage) || 0)));
    assert.deepEqual(shown.map((beat) => beat.attacker), strikes.map(({ event }) => event.attacker));
    for (const beat of beats) assert.ok(beat.hp.every((hp) => hp >= 0));
  }
});

test("a step's last beat carries the HP the step really ended on", () => {
  const session = autoMatch(5);
  const pair = stagePair(session.game, 0);
  for (let guard = 0; guard < 4000 && !session.over; guard += 1) {
    const from = session.game.events.length;
    const before = stageHp(session.game, pair);
    session.stepBots({ pace: "decision" });
    const after = stageHp(session.game, pair);
    const beats = liveBeats({ events: session.game.events, from, pair, before, after });
    if (beats.length) assert.deepEqual(beats.at(-1).hp, after);
  }
});

test("status beats target the staged seat and preserve remaining stacks through a tick", () => {
  const arena = { effects: [{ id: "poison", name: "Ink Blot", stacks: 2, turns: null }], armed: null, reimburse: false, lastZone: null };
  const events = [
    { type: "promotion", player: 3, belt: "Yellow" },
    { type: "arena-effect", player: 0, kind: "applied", effect: "wetfloor", effectName: "Wet Floor", stacks: 1 },
    { type: "arena-effect", player: 3, kind: "tick", effect: "poison", effectName: "Ink Blot", amount: 2 },
    { type: "status", player: 3, kind: "removed", status: "Ink Blot", left: 1 },
    { type: "attack", attacker: 3, defender: 1, damage: 3 },
  ];
  const beats = liveBeats({ events, from: 1, pair: [1, 3], before: [20, 20], after: [17, 18], startArena: [undefined, arena] });
  assert.deepEqual(beats.map((beat) => beat.kind), ["status", "attack"]);
  assert.equal(beats[0].player, 1);
  assert.equal(beats[0].moment.index, 2);
  assert.deepEqual(beats[0].hp, [20, 18]);
  assert.equal(beats[0].arena[1].effects[0].stacks, 2);
  assert.equal(beats[1].arena[1].effects[0].stacks, 1);
  assert.equal(arena.effects[0].stacks, 2);
});

test("key moments: a new round, a promotion, Critical once per fighter; never every strike", () => {
  const fighters = [{ name: "Mira", maxHp: 20 }, { name: "Gus", maxHp: 20 }];
  const strike = { kind: "attack", round: 2, attacker: 0, damage: 3, zone: "High", card: "x", reversal: false, blocked: false, hp: [20, 17], at: 4 };
  let told = { ...NOTHING_TOLD, round: 1 };
  ({ told } = keyMoments(told, { round: 1, beats: [strike], fighters, hp: [20, 17] }));
  const quiet = keyMoments(told, { round: 1, beats: [strike], fighters, hp: [20, 17] });
  assert.deepEqual(quiet.said, [], "a strike alone is not announced");
  const round = keyMoments(told, { round: 2, beats: [], fighters, hp: [20, 6] });
  assert.equal(round.said.length, 2);
  assert.match(round.said[0], /^Round 2\. Mira 20 HP, Gus 6 HP\.$/);
  assert.equal(round.said[1], "Gus is Critical.");
  const again = keyMoments(round.told, { round: 2, beats: [], fighters, hp: [20, 5] });
  assert.deepEqual(again.said, [], "Critical is said once");
  const belt = keyMoments(again.told, { round: 2, beats: [{ kind: "promotion", round: 2, player: 0, belt: "Yellow", hp: [20, 5], at: 9 }], fighters, hp: [20, 5] });
  assert.deepEqual(belt.said, ["Mira is promoted to Yellow Belt."]);
});

test("over whole bouts in the pop-up, the live region speaks at most rounds + promotions + 4 times, in the third person", () => {
  for (const seed of [8, 19]) {
    const due = [];
    let now = 0;
    const clock = { schedule: (run, ms) => { const timer = { at: now + ms, run }; due.push(timer); return timer; }, cancel: (timer) => { const index = due.indexOf(timer); if (index >= 0) due.splice(index, 1); }, now: () => now };
    const memory = () => { const map = new Map(); return { getItem: (key) => map.get(key) ?? null, setItem: (key, value) => map.set(key, value), removeItem: (key) => map.delete(key) }; };
    const bout = new LiveBout({ clock, storage: memory(), visit: memory(), hidden: () => false, file: () => null, announceLive: () => {}, readSpeed: () => 4, writeSpeed: () => {} });
    const session = autoMatch(seed);
    const heard = new Map();
    const captions = new Set();
    bout.subscribe(() => { const { announcement, caption } = bout.snapshot(); if (announcement.text) heard.set(announcement.id, announcement.text); captions.add(caption); });
    bout.adopt(session, "leave");
    for (let guard = 0; guard < 100000 && due.length; guard += 1) {
      due.sort((a, b) => a.at - b.at);
      const next = due.shift();
      now = next.at;
      next.run();
    }
    assert.equal(bout.snapshot().status, "finished");
    const promotions = session.game.events.filter((event) => event.type === "promotion").length;
    assert.ok(heard.size <= session.game.round + promotions + 4, `${heard.size} announcements in ${session.game.round} rounds`);
    // A card's own name may say "You" (the Second Printing's "You Missed, Congratulations."): only the words around it count.
    const cardNames = [...session.game.data.byId.values()].map((card) => card.name).filter(Boolean).sort((a, b) => b.length - a.length);
    const unnamed = (caption) => cardNames.reduce((text, name) => text.split(name).join("a card"), caption);
    for (const caption of captions) assert.doesNotMatch(unnamed(caption), /\bYou\b|\byour\b/, caption);
  }
});

test("the chip's name gives the round and both fighters' HP with a word", () => {
  const name = chipName(3, [{ name: "Mira", maxHp: 20 }, { name: "Gus", maxHp: 20 }], [14, 6]);
  assert.equal(name, "Auto bout, round 3: Mira 14 of 20 HP, Steady; Gus 6 of 20 HP, Critical. Open");
});
