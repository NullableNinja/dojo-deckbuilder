// The reel's bookkeeping rides on its strikes (app/mat/reel-fold.ts; lead, Dec 22: "every beat a hit"). A status or a
// promotion that leaves HP as it was is no longer a beat of its own; it is a note on the nearest strike in its round, and
// none is lost or reordered. Statuses that change HP, strikes and the closing beat stay beats.
import test from "node:test";
import assert from "node:assert/strict";
import { EngineSession } from "../../app/mat/engine-session.ts";
import { withEdition } from "../../app/play/editions.ts";
import { reelBeats } from "../../app/mat/bout-reel.ts";
import { noteWords } from "../../app/mat/reel-fold.ts";

/** A seeded computer-vs-computer Quick Duel, run to its end with an HP snapshot after every step, as a reel host does. */
function bout(seed) {
  const table = withEdition({ tempo: true, locations: true, balancedMarket: true, houseRules: [] }, "second-printing");
  const session = new EngineSession({ mode: "quick-duel", seed, fighters: ["DDB-CHR-CORE-001", "DDB-CHR-CORE-011"], humanSeats: [], rulesVersion: "test", table, difficulty: "certified" });
  const game = session.game;
  const hpNow = () => [game.players[0].hp, game.players[1].hp];
  const start = hpNow();
  const snapshots = [];
  for (let guard = 0; guard < 3000 && game.winner === null; guard += 1) { session.stepBots(); snapshots.push({ events: game.events.length, hp: hpNow() }); }
  const args = { events: game.events, snapshots, start, winner: game.winner, reason: game.reason };
  return { start, all: reelBeats({ ...args, fold: false }), folded: reelBeats(args) };
}

const SEEDS = [11, 12, 13, 14, 15];

test("every beat left is a strike, an HP change or the close; the bookkeeping is gone from the beats", () => {
  for (const seed of SEEDS) {
    const { start, folded } = bout(seed);
    let hp = start;
    for (const beat of folded) {
      if (beat.kind === "status") assert.notDeepEqual(beat.hp, hp, `seed ${seed}: a status beat changes HP`);
      assert.notEqual(beat.kind, "promotion", `seed ${seed}: promotions ride on strikes`);
      hp = beat.hp;
    }
    assert.equal(folded.at(-1).kind, "finish");
  }
});

test("nothing is lost or reordered: every folded moment rides once, in log order, on a strike in its round when it has one", () => {
  let riders = 0;
  for (const seed of SEEDS) {
    const { all, folded } = bout(seed);
    const shown = folded.flatMap((beat) => [...(beat.folded ?? []), beat]).filter((beat) => "at" in beat).map((beat) => beat.at).sort((a, b) => a - b);
    assert.deepEqual(shown, all.filter((beat) => "at" in beat).map((beat) => beat.at), `seed ${seed}: the same moments`);
    for (const host of folded) for (const rider of host.folded ?? []) {
      const strikesInRound = folded.some((beat) => beat.kind === "attack" && beat.round === rider.round);
      if (host.kind === "attack" && strikesInRound) assert.equal(host.round, rider.round, `seed ${seed}: a note stays in its round`);
      assert.ok(noteWords(rider).length > 0);
      riders += 1;
    }
  }
  assert.ok(riders > 0, "the seeds fold some moments onto a host, so the riders were checked");
});

test("the folded reel is much shorter, and its HP story ends where the bout did", () => {
  let before = 0, after = 0;
  for (const seed of SEEDS) {
    const { all, folded } = bout(seed);
    before += all.length; after += folded.length;
    assert.deepEqual(folded.at(-1).hp, all.at(-1).hp);
  }
  assert.ok(after < before * 0.75, `${after} beats after folding, ${before} before`);
});

test("a chip says the moment in a few words", () => {
  const status = (moment) => ({ kind: "status", round: 1, player: 0, moment: { index: 0, player: 0, ...moment }, hp: [10, 10], at: 0 });
  assert.equal(noteWords(status({ kind: "applied", effectName: "Rush Order" })), "+Rush Order");
  assert.equal(noteWords(status({ kind: "stacked", effectName: "Crumpled", stacks: 2 })), "Crumpled ×2");
  assert.equal(noteWords(status({ kind: "absorbed", amount: 1 })), "Barrier −1");
  assert.equal(noteWords(status({ kind: "ended", effectName: "Scorch" })), "Scorch off");
  assert.equal(noteWords({ kind: "promotion", round: 1, player: 1, belt: "Gold", hp: [10, 10], at: 0 }), "Gold Belt");
});

test("a Belt chip comes first and is never counted into the rest; the strip agrees with the latest note", async () => {
  const { foldReelBeats, notesFor } = await import("../../app/mat/reel-fold.ts");
  const status = (at, kind, effectName, belt) => ({ kind: "status", round: 1, player: 0, moment: { index: at, player: 0, kind, effectName }, hp: [20, 20], at, status: { belts: [belt, "White"] } });
  const strike = { kind: "attack", round: 1, attacker: 0, damage: 2, zone: "Mid", card: "x", reversal: false, blocked: false, hp: [20, 18], at: 1, status: { belts: ["White", "White"] } };
  const promotion = { kind: "promotion", round: 1, player: 0, belt: "Gold", hp: [20, 18], at: 6, status: { belts: ["Gold", "White"] } };
  const beats = [strike, status(2, "applied", "Rush Order", "White"), status(3, "applied", "Scorch", "White"), status(4, "stacked", "Crumpled", "White"), status(5, "applied", "Barrier", "White"), promotion, { kind: "finish", round: 1, winner: 0, reason: "knockout", hp: [20, 0] }];
  const [host] = foldReelBeats(beats, [20, 20]);
  const notes = notesFor(host, 0);
  assert.deepEqual(notes[0], { words: "Gold Belt", belt: true }, "the promotion leads");
  assert.equal(notes.filter((note) => note.belt).length, 1);
  assert.deepEqual(host.status, promotion.status, "the strip shows the Belt the chip shows");
});

test("a note never rides across a barrier (the Ladder's Finish it pause), so a pause shows nothing from after it", async () => {
  const { foldReelBeats } = await import("../../app/mat/reel-fold.ts");
  const strike = (at, round) => ({ kind: "attack", round, attacker: 0, damage: 1, zone: "Mid", card: "x", reversal: false, blocked: false, hp: [20, 20 - at], at });
  const tick = { kind: "status", round: 2, player: 0, moment: { index: 11, player: 0, kind: "applied", effectName: "Rush Order" }, hp: [20, 10], at: 11 };
  const beats = [strike(10, 2), tick, strike(14, 2), { kind: "finish", round: 2, winner: 0, reason: "knockout", hp: [20, 0] }];
  const free = foldReelBeats(beats, [20, 20]);
  assert.equal(free[0].folded?.length, 1, "with no barrier it rides on the nearest strike, before it");
  const paused = foldReelBeats(beats, [20, 20], [10]);
  assert.equal(paused[0].folded, undefined, "the strike before the pause carries nothing from after it");
  assert.equal(paused[1].folded?.length, 1, "it rides on the strike after the pause");
});
