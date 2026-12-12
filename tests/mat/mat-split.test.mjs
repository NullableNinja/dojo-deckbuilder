// The mat after the lane-07 split (docs/cleanup/lanes/lane-07.md): the moment clock (app/mat/use-mat-timers.ts), the
// plug-in slot seam (app/mat/mat-slots.ts) and the tablet team sheet's roster (app/mat/mat-team-sheet.tsx), tested by
// behaviour rather than by reading their source.
import test from "node:test";
import assert from "node:assert/strict";
import "../helpers/tsx-hooks.mjs";
import { hostHook } from "../helpers/hook-host.mjs";

const { useMatTimers, FINAL_HIT_MS, FINAL_HIT_STILL_MS } = await import("../../app/mat/use-mat-timers.ts");
const { MAT_SLOTS, slotsIn } = await import("../../app/mat/mat-slots.ts");

/** Timers that remember each timeout's delay, fired by hand. */
function clock() {
  let next = 1;
  const pending = new Map();
  return {
    setTimeout: (callback, ms = 0) => { pending.set(next, { callback, ms }); return next++; },
    clearTimeout: (id) => { pending.delete(id); },
    delays: () => [...pending.values()].map((entry) => entry.ms),
    fire() { const due = [...pending.values()]; pending.clear(); due.forEach(({ callback }) => callback()); },
  };
}

function hosted({ still = false } = {}) {
  const timers = clock();
  globalThis.window = timers;
  const world = { tick: 0, over: false, beatUntil: { current: 0 }, queue: [], timers };
  world.host = hostHook(() => useMatTimers({ tick: world.tick, over: world.over, still, beatUntil: world.beatUntil, next: () => world.queue.shift() ?? null }));
  world.move = (moment) => { if (moment) world.queue.push(moment); world.tick += 1; world.host.rerender(); };
  return world;
}

const HIT = { moment: { cue: "POW!", tone: "damage" }, ms: 1200 };

test("a moment shows with its id and length, holds the computer back until it has played out, then clears", () => {
  const world = hosted();
  assert.equal(world.host.current.vfx, null);
  const before = performance.now();
  world.move(HIT);
  assert.equal(world.host.current.vfx.cue, "POW!");
  assert.equal(world.host.current.vfx.ms, 1200);
  assert.equal(world.host.current.vfx.id, 1);
  assert.ok(world.beatUntil.current >= before + 1200, "beatUntil is the end of the moment");
  assert.deepEqual(world.timers.delays(), [1200]);
  world.timers.fire();
  world.host.rerender();
  assert.equal(world.host.current.vfx, null);
});

test("a move with no new moment leaves the one on screen to clear on its own timer", () => {
  const world = hosted();
  world.move(HIT);
  world.move(null);
  assert.equal(world.host.current.vfx.cue, "POW!", "still on screen");
  assert.deepEqual(world.timers.delays(), [1200], "one clear-up timer, not a second");
  world.move({ moment: { cue: "WHAM!", tone: "damage" }, ms: 800 });
  assert.equal(world.host.current.vfx.id, 2);
  assert.deepEqual(world.timers.delays(), [800], "a new moment replaces the old clear-up timer");
});

test("the match's last strike is seen to land before the result, capped at the final-hit hold (shorter when still)", () => {
  for (const still of [false, true]) {
    const world = hosted({ still });
    world.move(HIT);
    world.timers.fire();
    world.over = true;
    world.move({ moment: { cue: "K.O.!", tone: "damage" }, ms: 5000 });
    assert.equal(world.host.current.lastBeatDone, false);
    const cap = still ? FINAL_HIT_STILL_MS : FINAL_HIT_MS;
    assert.ok(world.timers.delays().includes(cap), `the hold is capped at ${cap} ms`);
    world.timers.fire();
    world.host.rerender();
    assert.equal(world.host.current.lastBeatDone, true);
    world.over = false;
    world.move(null);
    assert.equal(world.host.current.lastBeatDone, false, "a match back on (a restart) is not settled");
  }
});

test("the slot seam is an append-only registry: it starts empty and an area lists only its own slots", () => {
  assert.ok(Array.isArray(MAT_SLOTS));
  assert.deepEqual(slotsIn("hud"), MAT_SLOTS.filter((entry) => entry.area === "hud"));
  const fake = [{ id: "a", area: "hud" }, { id: "b", area: "actions" }, { id: "c", area: "hud" }];
  assert.deepEqual(slotsIn("hud", fake).map((entry) => entry.id), ["a", "c"]);
  assert.deepEqual(slotsIn("actions", fake).map((entry) => entry.id), ["b"]);
});

test("the team sheet reads the roster once: the active fighter's HP is the seat's, the bench keeps its own, and tags match by index", async () => {
  const { teamMembers, memberState } = await import("../../app/mat/mat-team-sheet.tsx");
  const fighter = (name) => ({ catalogId: name, name });
  const seat = { hp: 7, maxHp: 20, activeIndex: 1, roster: [
    { character: fighter("A"), hp: 12, maxHp: 18 },
    { character: fighter("B"), hp: 99, maxHp: 99 },
    { character: fighter("C"), hp: 0, maxHp: 15, knockedOut: true },
  ] };
  const tag = { type: "tag", playerId: 0, fighterIndex: 0 };
  const members = teamMembers(seat, [tag]);
  assert.deepEqual(members.map((member) => [member.card.name, member.hp, member.maxHp, member.percent, member.active, member.knockedOut]), [
    ["A", 12, 18, 67, false, false], ["B", 7, 20, 35, true, false], ["C", 0, 15, 0, false, true],
  ]);
  assert.equal(members[0].tag, tag);
  assert.equal(members[1].tag, null);
  assert.deepEqual(members.map(memberState), ["12/18 HP", "On the mat", "K.O."]);
  assert.deepEqual(teamMembers({ hp: 1, maxHp: 1, activeIndex: 0 }, []), [], "a seat with no team has no rows");
});
