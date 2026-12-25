// Stop kinds are read from data, never from a stop's name (content/field-test.json stopKinds.summary; Ladder rules
// audit #9): "off the clock" is the stopKinds field offTheClock, which gives a stop's bouts the grudge event kind that
// app/result/match-events.ts never pays or charges; defaultView "reel" plays a stop's auto-battle in the reel; and the
// stops that deal offers are the "offers" stops that spend no Per Diem. Every field of a stop kind is one the code
// reads: the grudge match's merit, timesheet and duplicate lossHpShare, and the flat infirmaryHeal, are gone.
import "../equivalence/base-roster-pin.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import config from "../../content/field-test.json" with { type: "json" };
import { boutSetup, GRUDGE_EVENT_KIND, isFight, newRun, offTheClockStop, rerollOffers, spendsCash, stopDefaultView, stopsFor } from "../../engine/ladder/run.mjs";
import { dealsOffers } from "../../engine/ladder/walk.mjs";

const KNOWN_FIELDS = new Set(["resolver", "label", "currency", "from", "offTheClock", "defaultView", "namedTwist", "stepUp", "hpBonus", "lockerKeys", "floorBoss", "grudge", "limpsOnLoss", "limpTitle", "wonTitle"]);
const kinds = Object.entries(config.stopKinds).filter(([key]) => key !== "summary");

test("every stop kind's fields are ones the code reads, and the flat infirmaryHeal knob is gone", () => {
  for (const [kind, spec] of kinds) for (const field of Object.keys(spec)) assert.ok(KNOWN_FIELDS.has(field), `${kind}.${field}`);
  assert.equal("infirmaryHeal" in config, false);
  assert.equal("merit" in config.rival, false);
  assert.equal("timesheet" in config.rival, false);
});

test("an off-the-clock stop's bouts carry the grudge event kind, which the result registry never pays or charges", async () => {
  const { MATCH_EVENTS } = await import("../../app/result/match-events.ts");
  assert.deepEqual(kinds.filter(([, spec]) => spec.offTheClock).map(([kind]) => kind), ["rival"]);
  assert.equal(MATCH_EVENTS[GRUDGE_EVENT_KIND].offClock, true);
  assert.equal(MATCH_EVENTS[GRUDGE_EVENT_KIND].pays, false);
  let checked = 0;
  for (let seed = 1; seed <= 40; seed += 1) {
    const run = newRun("DDB-CHR-CORE-001", seed, "2026-12-14T08:00:00Z");
    stopsFor(run).forEach((stop, index) => {
      if (!["bout", "elite", "boss", "rival"].includes(stop.kind)) return;
      const setup = boutSetup({ ...run, stop: index, lanes: stop.half !== undefined ? { [stop.half]: stop.lane } : {} });
      assert.equal(setup.event.kind, offTheClockStop(stop.kind) ? GRUDGE_EVENT_KIND : "field-test", `${stop.kind}`);
      checked += 1;
    });
  }
  assert.ok(checked > 100);
});

test("the auto-battle reads the data: off the clock files nothing, and a defaultView reel plays whatever the switch says", () => {
  const source = readFileSync(new URL("../../app/ladder/ladder-auto-battle.ts", import.meta.url), "utf8");
  assert.doesNotMatch(source, /kind === "rival"/, "never the stop's name");
  assert.match(source, /const offClock = offTheClockStop\(currentStop\(run\)\?\.kind\);/);
  assert.match(source, /const watched = watch \|\| stopDefaultView\(stop\.kind\) === "reel";/);
  assert.equal(stopDefaultView("rival"), "reel");
  assert.equal(stopDefaultView("bout"), null);
});

test("the stops that deal offers are the offers stops that spend no Per Diem: a lucky find, the Supply Closet, a vending machine", () => {
  const offers = kinds.filter(([, spec]) => spec.resolver === "offers").map(([kind]) => kind);
  assert.deepEqual(offers.filter((kind) => dealsOffers(kind)).sort(), ["boon", "supply", "vending"]);
  assert.equal(dealsOffers("shop"), false, "the merchant spends Per Diem");
  assert.ok(spendsCash("shop"));
  for (const kind of ["bout", "event", "fork", "infirmary", "corridor"]) assert.equal(dealsOffers(kind), false, kind);
  const walk = readFileSync(new URL("../../engine/ladder/walk.mjs", import.meta.url), "utf8");
  assert.match(walk, /export const dealsOffers = \(kind\) => resolverOf\(kind\) === "offers" && !spendsCash\(kind\);/);
  const run = newRun("DDB-CHR-CORE-001", 5, "2026-12-14T08:00:00Z");
  const vending = stopsFor(run).findIndex((stop) => stop.kind === "vending");
  assert.equal(rerollOffers({ ...run, stop: vending }).rerolls, run.rerolls - 1, "a vending machine rerolls, as before");
});

// The lead's follow-up to #9: fight kinds come from data too. isFight is "the stop kind's resolver is fight"; bout,
// elite and boss join the grudge match in stopKinds; and every stop kind the data walks must be declared, or the walk
// refuses to load (an undeclared kind would otherwise resolve as nothing at all).
test("a fight is a stop kind whose resolver is fight, and every stop kind the walk uses is declared", () => {
  const fights = kinds.filter(([, spec]) => spec.resolver === "fight").map(([kind]) => kind).sort();
  assert.deepEqual(fights, ["boss", "bout", "elite", "rival"]);
  for (const [kind] of kinds) assert.equal(isFight(kind), fights.includes(kind), kind);
  assert.equal(isFight(undefined), false);
  assert.equal(isFight("unknown-kind"), false);
  const walk = readFileSync(new URL("../../engine/ladder/walk.mjs", import.meta.url), "utf8");
  assert.match(walk, /export const isFight = \(kind\) => resolverOf\(kind\) === "fight";/);
  assert.doesNotMatch(walk, /kind === "bout"/, "never a list of names");
  assert.match(walk, /if \(UNDECLARED\.length\)\n\s*throw new Error/);
  for (let seed = 1; seed <= 60; seed += 1) {
    for (const stop of stopsFor(newRun("DDB-CHR-CORE-001", seed, "2026-12-14T08:00:00Z"))) assert.ok(config.stopKinds[stop.kind]?.resolver, `seed ${seed}: ${stop.kind}`);
  }
});
