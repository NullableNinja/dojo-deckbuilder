// Paper Foley: engine events map to office sounds in order, and a long computer turn never runs past four seconds.
import test from "node:test";
import assert from "node:assert/strict";
import { foleyCuesFor } from "../../app/mat/foley-cues.ts";

test("a block stamps, a hit slaps, a heavy hit tears", () => {
  const cues = foleyCuesFor([
    { type: "attack", attacker: 0, defender: 1, damage: 0 },
    { type: "attack", attacker: 0, defender: 1, damage: 3 },
    { type: "attack", attacker: 0, defender: 1, damage: 8 },
  ], 0);
  assert.deepEqual(cues.map((cue) => cue.sound), ["stamp", "slap", "tear-heavy"]);
  assert.ok(cues[1].delay > cues[0].delay && cues[2].delay > cues[1].delay, "sounds are spaced in order");
});

test("a reversal whooshes before its strike, and a knockout follows the hit", () => {
  const cues = foleyCuesFor([{ type: "attack", damage: 5, reversal: true }, { type: "knockout", player: 1 }], 0);
  assert.deepEqual(cues.map((cue) => cue.sound), ["whoosh", "slap", "knockout"]);
});

test("victory and defeat depend on who is listening", () => {
  assert.equal(foleyCuesFor([{ type: "victory", player: 0 }], 0)[0].sound, "victory");
  assert.equal(foleyCuesFor([{ type: "victory", player: 1 }], 0)[0].sound, "defeat");
});

test("arena effects sound when they land, not when they end or are resisted", () => {
  const cues = foleyCuesFor([
    { type: "arena-effect", kind: "applied", effect: "burn" },
    { type: "arena-effect", kind: "ended", effect: "burn" },
    { type: "arena-effect", kind: "resisted", effect: "freeze" },
    { type: "arena-effect", kind: "torn", effect: "freeze" },
  ], 0);
  assert.deepEqual(cues.map((cue) => cue.sound), ["crackle", "rip"]);
});

test("events with no prop stay silent and a long batch is compressed to four seconds", () => {
  assert.equal(foleyCuesFor([{ type: "turn-snapshot" }, { type: "xp-generated" }], 0).length, 0);
  const long = foleyCuesFor(Array.from({ length: 40 }, () => ({ type: "promotion" })), 0);
  assert.ok(long.at(-1).delay <= 4000);
});

test("a hit's slap has a take per zone (High crisp, Mid, Low a thud), so a run of hits does not repeat one sound", () => {
  const takes = ["High", "Mid", "Low", "Any"].map((zone) => foleyCuesFor([{ type: "attack", damage: 3, zone }], 0)[0].variant);
  assert.deepEqual(takes, [0, 1, 2, 1], "an unzoned hit takes the middle one");
  assert.equal(foleyCuesFor([{ type: "attack", damage: 0, zone: "High" }], 0)[0].variant, undefined, "a block keeps its one stamp");
});

test("a landed strike the player threw or took ticks once (10ms); someone else's exchange does not", async () => {
  const { landsOn, IMPACT_TICK_MS } = await import("../../app/mat/foley-cues.ts");
  assert.equal(IMPACT_TICK_MS, 10);
  assert.equal(landsOn([{ type: "attack", attacker: 0, defender: 1, damage: 3 }], 0), true);
  assert.equal(landsOn([{ type: "attack", attacker: 1, defender: 0, damage: 0 }], 0), true, "a blocked strike on you lands too");
  assert.equal(landsOn([{ type: "attack", attacker: 1, defender: 2, damage: 3 }], 0), false);
  assert.equal(landsOn([{ type: "play-card", player: 0 }], 0), false);
});
