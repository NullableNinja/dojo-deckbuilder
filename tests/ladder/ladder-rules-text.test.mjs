// The Ladder's words match its rules (Ladder rules audit, findings 5-8): a twist's prize as dealt, a grudge loss as
// filed, rerolls where the run allows them, and an elite or grudge match on a floor already at the top level (Floors
// 5-7 are master, so stepUp cannot go higher) says so instead of promising "one above".
import "../equivalence/base-roster-pin.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import config from "../../content/field-test.json" with { type: "json" };
import { boutSetup, newRun, recordBout, rivalFor, stopsFor } from "../../engine/ladder/run.mjs";
import { dealsOffers } from "../../engine/ladder/walk.mjs";

const { difficultyName } = await import("../../app/ladder/ladder-difficulty.ts");

const twists = Object.values(config.eliteTwists).filter(Array.isArray).flat();
const TOP = ["student", "certified", "master"].at(-1);

test("Printed Twice says what its prize deals: a card from the Market, not a copy of their best card", () => {
  const printed = twists.filter((twist) => twist.id === "duplex");
  assert.ok(printed.length > 0);
  for (const twist of printed) {
    assert.deepEqual(twist.prize, [{ kind: "card", from: "market" }]);
    assert.match(twist.text, /A card from the Market joins your deck if you win\./);
    assert.doesNotMatch(twist.text, /best card/);
  }
});

test("a grudge match's stakes say a loss limps on at no more than 25% of Max HP, never healed, as recordBout files it", () => {
  let checked = 0;
  for (let seed = 1; seed <= 200 && checked < 3; seed += 1) {
    const run = newRun("DDB-CHR-CORE-001", seed, "2026-12-14T08:00:00Z");
    stopsFor(run).forEach((stop, index) => {
      if (stop.kind !== "rival" || checked >= 3) return;
      const here = { ...run, stop: index, lanes: { [stop.half]: stop.lane }, hp: 3 };
      const stakes = rivalFor(here).stakes;
      assert.match(stakes, new RegExp(`no more than ${Math.round(config.rival.lossHpShare * 100)}% of Max HP \\(a loss never heals you\\)`));
      const lost = recordBout(here, { stop: index, won: false, hpAfter: 0, opponentId: rivalFor(here).opponentId, auto: true });
      assert.equal(lost.hp, 3, "below the share already: a loss leaves you where you were");
      checked += 1;
    });
  }
  assert.equal(checked, 3);
  assert.match(config.rival.summary, /no more than lossHpShare of Max HP \(a loss never heals you\)/);
});

test("the reroll summary names every stop a reroll works at: each stop that deals offers", () => {
  assert.match(config.rerollSummary, /^At any offer stop \(a lucky find, the Supply Closet or a vending machine\)/);
  for (const kind of ["boon", "supply", "vending"]) assert.ok(dealsOffers(kind), kind);
});

test("an elite or grudge match on a floor already at the top level is marked so, and the bout panel says so", () => {
  let top = 0, below = 0;
  for (let seed = 1; seed <= 30; seed += 1) {
    const run = newRun("DDB-CHR-CORE-001", seed, "2026-12-14T08:00:00Z");
    stopsFor(run).forEach((stop, index) => {
      if (stop.kind !== "elite") return;
      const setup = boutSetup({ ...run, stop: index });
      const atTop = config.floors[stop.floor].difficulty === TOP && setup.difficulty === TOP;
      if (atTop) { top += 1; assert.equal(setup.topLevel, true, `floor ${stop.floor + 1}`); }
      else { below += 1; assert.equal(setup.topLevel, undefined, `floor ${stop.floor + 1}`); }
    });
  }
  assert.ok(top > 0 && below > 0);
  assert.equal(boutSetup(newRun("DDB-CHR-CORE-001", 1, "2026-12-14T08:00:00Z")).topLevel, undefined, "a plain bout asks no step");
  const panel = readFileSync(new URL("../../app/ladder/ladder-stop-panel.tsx", import.meta.url), "utf8");
  assert.match(panel, /\{setup\.topLevel && <p className="field-top-level">Already at the top level: this /);
  assert.match(panel, /plays at \{difficultyName\(setup\.difficulty\)\}, like the floor\./, "the display name (Master), not the id");
  assert.equal(difficultyName("master"), "Master");
});
