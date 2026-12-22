// The between-stage heal on the mat (app/mat/stage-heal-beat.ts, owner decision Dec 21): the card is mounted for the
// whole V3 fight, so a heal that lands while the Boss's header is down between stages still shows; it shows each new
// heal once, for its moment; and a saved fight that reopens does not replay the heal already in its log.
import "../helpers/tsx-hooks.mjs";
import assert from "node:assert/strict";
import test from "node:test";
import { fakeTimers, hostHook } from "../helpers/hook-host.mjs";

const { BossTelegraphStrip } = await import("../../app/mat/boss-telegraph.tsx");
const { StageHealCard } = await import("../../app/mat/boss-v3-strip.tsx");
const { stageHealBeat, useStageHealBeat } = await import("../../app/mat/stage-heal-beat.ts");

const heal = (amount) => ({ type: "boss-stage-heal", amount, healed: [] });
const between = { defeated: true, encounter: "e", phase: { index: 0, count: 2 }, plan: null };

test("the strip keeps the heal card mounted while the Boss is down between stages, beside the announcer", () => {
  const game = { bossV3View: () => between, events: [heal(25)] };
  const tree = BossTelegraphStrip({ game, tick: 0, still: false });
  const parts = [tree.props.children].flat();
  assert.ok(parts.some((part) => part?.type === StageHealCard), "the heal card is in the strip's tree with no Boss header");
});

test("a new heal shows once for its moment with the capped line, and a reopened fight does not replay an old one", () => {
  const timers = fakeTimers();
  const realSetTimeout = globalThis.setTimeout; const realClearTimeout = globalThis.clearTimeout;
  Object.assign(globalThis, { setTimeout: timers.setTimeout, clearTimeout: timers.clearTimeout });
  try {
    const game = { events: [{ type: "boss-defeated" }] };
    const host = hostHook(() => useStageHealBeat(game));
    assert.equal(host.current, null, "nothing at fight open");
    game.events.push(heal(25));
    host.rerender();
    assert.equal(host.current?.line, "Between stages: your team heals up to 25");
    timers.fire(); host.rerender();
    assert.equal(host.current, null, "taken down after its moment");
    const reopened = hostHook(() => useStageHealBeat(game));
    assert.equal(reopened.current, null, "a reopened fight does not replay the heal in its log");
    game.events.push({ type: "boss-plan" }, heal(25));
    reopened.rerender();
    assert.equal(reopened.current?.key, game.events.length - 1, "the next heal shows");
  } finally { Object.assign(globalThis, { setTimeout: realSetTimeout, clearTimeout: realClearTimeout }); }
  assert.equal(stageHealBeat({ events: [] }), null);
});
