// engine/run/ (docs/ladder-v2/contract.md "Engine"): the Corporate Ladder's framework-free, seeded run layer.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dealEvent, duePayoff, unlockAfter } from "../../engine/run/events.mjs";
import { applyRunEffects, cashCost, dealRunEffects, describeEffects, fromLegacyEffects, settleGamble, sumEffects, takeEdge, validateEffects } from "../../engine/run/effects.mjs";
import { applyTwist, bossCaseFor, eliteTwistFor, noticeFor, reputationHp } from "../../engine/run/twists.mjs";
import { buildStops, dealLayouts, forkTradeStats, nextStopIndex, LAYOUT_STEP } from "../../engine/run/ladder-path.mjs";
import { stepRng } from "../../engine/run/seeds.mjs";

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const config = read("../../content/field-test.json");
const { events } = read("../../content/ladder-events.json");
const RULES = config.incidentDeck;
const office = (extra = {}, rng = stepRng(1, 1)) => dealEvent({ events, deck: "office", band: "early", place: "mailroom", rarityWeights: RULES.rarityWeights, unseenWeight: RULES.unseenWeight, ...extra }, rng);

test("dealEvent is deterministic for a seed and stays in its deck, band and place", () => {
  assert.equal(office({}, stepRng(5, 3)).id, office({}, stepRng(5, 3)).id);
  for (let step = 0; step < 60; step += 1) {
    const event = office({}, stepRng(9, step));
    assert.equal(event.deck, "office");
    assert.ok(event.bands.includes("early"));
    const landing = dealEvent({ events, deck: "landing", place: "toner-annex" }, stepRng(9, step));
    assert.ok(!landing.places || landing.places.includes("toner-annex"), landing.id);
  }
  assert.equal(dealEvent({ events, deck: "nothing-here" }, stepRng(1, 1)), null);
});

test("dealEvent never repeats an event seen this run, and returns null when the deck is spent", () => {
  const seen = [];
  for (let step = 0; step < 6; step += 1) {
    const event = dealEvent({ events, deck: "wager", seen }, stepRng(3, step));
    assert.ok(!seen.includes(event.id));
    seen.push(event.id);
  }
  assert.equal(dealEvent({ events, deck: "wager", seen }, stepRng(3, 99)), null);
});

test("unseen-first: events never met are dealt far more often", () => {
  const pool = events.filter((event) => event.deck === "office" && event.bands.includes("early") && !event.requires && !Number.isFinite(event.heldBack));
  const fresh = pool.slice(0, 3).map((event) => event.id);
  let freshHits = 0;
  let plainHits = 0;
  for (let step = 0; step < 2000; step += 1) {
    if (fresh.includes(office({ fresh, unseenWeight: 4 }, stepRng(11, step)).id)) freshHits += 1;
    if (fresh.includes(office({ fresh, unseenWeight: 1 }, stepRng(11, step)).id)) plainHits += 1;
  }
  assert.ok(freshHits > plainHits * 2, `${freshHits} vs ${plainHits}`);
});

test("held-back tiers: explicit heldBack and hashed pacing tiers open with finished runs", () => {
  const held = events.find((event) => event.deck === "office" && event.heldBack === 3);
  assert.equal(unlockAfter(held, RULES.pacing), 3);
  const tiers = events.filter((event) => event.deck === "office" && !Number.isFinite(event.heldBack)).map((event) => unlockAfter(event, RULES.pacing));
  assert.ok(tiers.includes(0) && tiers.some((runs) => runs > 0), "some open now, some later");
  assert.deepEqual(tiers, events.filter((event) => event.deck === "office" && !Number.isFinite(event.heldBack)).map((event) => unlockAfter(event, RULES.pacing)), "stable");
  for (let step = 0; step < 300; step += 1) {
    const event = office({ pacing: RULES.pacing, runsFinished: 0, bands: undefined, band: "mid" }, stepRng(13, step));
    assert.equal(unlockAfter(event, RULES.pacing), 0, `${event.id} was held back`);
  }
  const veteran = new Set();
  for (let step = 0; step < 600; step += 1) veteran.add(office({ pacing: RULES.pacing, runsFinished: 10, band: "mid" }, stepRng(13, step)).id);
  assert.ok([...veteran].some((id) => unlockAfter(events.find((event) => event.id === id), RULES.pacing) > 0), "a veteran meets held-back events");
  assert.equal(unlockAfter({ id: "x", deck: "office" }, null), 0, "no pacing: open at once");
});

test("requires and payoffs: an errand's flag unlocks its payoff at the right stop", () => {
  const errand = events.find((event) => event.deck === "errand" && event.payoff === "door");
  assert.equal(duePayoff({ events, flags: [], at: "door" }), null);
  const payoff = duePayoff({ events, flags: [errand.sets], at: "door" });
  assert.equal(payoff.requires.flag, errand.sets);
  assert.equal(duePayoff({ events, flags: [errand.sets], at: "next-landing" }), null);
  assert.equal(duePayoff({ events, flags: [errand.sets], seen: [payoff.id], at: "door" }), null);
  assert.ok(!dealEvent({ events, deck: "payoff" }, stepRng(1, 1)), "a payoff needs its flag");
  const world = events.find((event) => event.requires?.worldFlag);
  for (let step = 0; step < 200; step += 1) assert.notEqual(office({ band: "mid" }, stepRng(17, step)).id, world.id);
});

test("effects: legacy form converts; validate, describe and the summing gamble", () => {
  const list = fromLegacyEffects({ cash: -2, gamble: { chance: 0.5, win: { cash: 5 }, lose: {} } });
  assert.deepEqual(validateEffects(list), []);
  assert.equal(cashCost(list), 2);
  const won = settleGamble(list, true);
  assert.deepEqual(won.effects, [{ kind: "cash", amount: 3 }], "a cash stake and a cash prize sum");
  assert.deepEqual(settleGamble(list, false).effects, [{ kind: "cash", amount: -2 }]);
  const hp = settleGamble(fromLegacyEffects({ hp: -3, maxHp: 1, gamble: { chance: 0.5, win: { hp: 5, maxHp: 2 }, lose: { hp: -1 } } }), true).effects;
  assert.deepEqual(hp, [{ kind: "hp", amount: 2 }, { kind: "maxHp", amount: 3 }], "every numeric key sums, not just hp");
  assert.deepEqual(sumEffects([{ kind: "bout.next", you: { focus: 1 } }, { kind: "bout.next", them: { hp: -3 }, you: { focus: 1 } }]), [{ kind: "bout.next", you: { focus: 2 }, them: { hp: -3 } }]);
  assert.match(describeEffects(list), /−2 Petty Cash · 50% chance: \+5 Petty Cash\. Otherwise: Nothing happens/);
  assert.match(describeEffects([{ kind: "bout.next", you: { focus: 2 }, them: { hp: -3 } }]), /Next bout: you \+2 Focus, opponent −3 HP/);
  assert.ok(validateEffects([{ kind: "desk" }]).length && validateEffects([{ kind: "bout.next", you: { xp: 2 } }]).length, "unknown kinds and non-seat fields fail");
  for (const event of events) for (const option of event.options) assert.doesNotThrow(() => describeEffects(option.effects), event.id);
});

test("sumEffects: two edges of one kind that cancel on a seat leave that seat out, as applying them does", () => {
  const cancelling = [{ kind: "bout.next", them: { hp: -3 } }, { kind: "bout.next", them: { hp: 3 } }];
  assert.deepEqual(sumEffects(cancelling), [{ kind: "bout.next" }]);
  assert.deepEqual(sumEffects([{ kind: "bout.next", you: { focus: 1 }, them: { hp: -3 } }, { kind: "bout.next", them: { hp: 3 } }]), [{ kind: "bout.next", you: { focus: 1 } }]);
});

test("effects: deal by rule, apply to the kit with cash, flags and edges", () => {
  const kit = { hp: 20, maxHp: 25, focus: 0, spares: 1, rerolls: 1, added: [], removed: [], equipment: [], picks: [] };
  const pools = { market: ["M1", "M2"], equipment: ["E1"], starter: ["S1"] };
  const dealt = dealRunEffects(kit, [{ kind: "card", from: "market" }, { kind: "equipment", from: "random" }, { kind: "shred", from: "starter" }, { kind: "copy", from: "added" }], stepRng(2, 2), pools);
  assert.deepEqual(dealt, dealRunEffects(kit, dealt.map(({ cardId, ...effect }) => effect), stepRng(2, 2), pools), "seeded");
  assert.ok(dealt.every((effect) => effect.cardId));
  let next = applyRunEffects(kit, dealt);
  assert.equal(next.added.length, 2);
  assert.deepEqual(next.equipment, ["E1"]);
  assert.deepEqual(next.removed, ["S1"]);
  next = applyRunEffects(next, [{ kind: "cash", amount: 4 }, { kind: "cash", amount: -9 }, { kind: "flag.set", flag: "form" }, { kind: "hp", amount: -50 }, { kind: "maxHp", amount: 2 }, { kind: "bout.next", them: { hp: -3 } }, { kind: "bout.boss", them: { hp: -4 } }, { kind: "rerolls", amount: 1 }]);
  assert.equal(next.cash, 0, "cash floors at 0");
  assert.equal(next.hp, 3, "an incident never knocks you out (1), then Max HP gained heals");
  assert.equal(next.maxHp, 27);
  assert.equal(next.rerolls, 2);
  assert.deepEqual(next.flags, ["form"]);
  assert.deepEqual(next.edges, { next: { them: { hp: -3 } }, boss: { them: { hp: -4 } } });
  assert.deepEqual(applyRunEffects(next, [{ kind: "flag.clear", flag: "form" }]).flags, []);
  assert.throws(() => applyRunEffects(kit, [{ kind: "gamble", chance: 1, win: [], lose: [] }]), /settle/);
  const bout = takeEdge(next);
  assert.deepEqual(bout.twist, { them: { hp: -3 } });
  assert.deepEqual(bout.kit.edges, { boss: { them: { hp: -4 } } });
  assert.deepEqual(takeEdge(next, { boss: true }).twist, { them: { hp: -7 } });
});

test("twists apply to seats: elite twists, boss Cases, Notices and Reputation", () => {
  const seats = [{ hp: 20, maxHp: 25, focus: 0, equipment: [] }, { hp: 16, maxHp: 16 }];
  const after = applyTwist(seats, { you: { hp: -3, focus: 1 }, them: { hp: 6, focus: 2, equipment: 1 } }, { dealEquipment: (seat) => `EQ-${seat}` });
  assert.deepEqual(after[0], { hp: 17, maxHp: 25, focus: 1, equipment: [] });
  assert.deepEqual(after[1], { hp: 22, maxHp: 22, focus: 2, equipment: ["EQ-1"] });
  assert.equal(applyTwist(seats, { you: { hp: -40 } })[0].hp, 1);
  assert.deepEqual(applyTwist(seats, {}), seats);
  assert.throws(() => applyTwist(seats, { them: { equipment: 1 } }), /dealer/);
  for (let floor = 0; floor < config.floors.length; floor += 1) {
    const twist = eliteTwistFor(config, floor, stepRng(4, floor));
    assert.ok(config.eliteTwists[config.floors[floor].eliteTwists].includes(twist));
    assert.equal(twist.id, eliteTwistFor(config, floor, stepRng(4, floor)).id);
    const entry = bossCaseFor(config, floor, stepRng(4, floor));
    if (floor < config.bossCasesFrom) assert.equal(entry, null);
    else assert.ok(entry && (!entry.bands || entry.bands.includes(config.floors[floor].band)));
  }
  assert.equal(noticeFor("2026-12-12", events.filter((event) => event.deck === "notice")).id, noticeFor("2026-12-12", events.filter((event) => event.deck === "notice")).id);
  const days = new Set(Array.from({ length: 30 }, (_, day) => noticeFor(`2026-12-${String(day + 1).padStart(2, "0")}`, events.filter((event) => event.deck === "notice")).id));
  assert.ok(days.size >= 3, "notices vary by day");
  assert.equal(reputationHp(config, 5, 10), 0, "Reputation is off by default");
  assert.equal(reputationHp({ reputation: { fromFloor: 3, opponentHpPerMaxHpGained: 0.5 } }, 4, 7), 3);
  assert.equal(reputationHp({ reputation: { fromFloor: 3, opponentHpPerMaxHpGained: 0.5 } }, 2, 7), 0);
});

test("buildStops: one flat list; a half floor follows its floor's boss and counts as the floor above", () => {
  const layouts = dealLayouts(config, 42);
  const stops = buildStops(config, layouts);
  const floorStops = stops.filter((stop) => stop.segment === "floor");
  assert.equal(floorStops.length, config.floors.reduce((sum, floor) => sum + floor.stops.length, 0));
  assert.deepEqual(buildStops(config).filter((stop) => stop.segment === "floor"), floorStops, "floor stops are the same with or without layouts");
  for (let half = 0; half < config.halfFloors.length; half += 1) {
    const mine = stops.filter((stop) => stop.half === half);
    const first = stops.indexOf(mine[0]);
    assert.equal(stops[first - 1].kind, "boss", "a half floor starts after a boss");
    assert.equal(stops[first - 1].floor, config.halfFloors[half].after);
    assert.ok(mine.every((stop) => stop.floor === config.halfFloors[half].after + 1 && stop.segment === "half"));
    assert.deepEqual(mine.map((stop) => stop.slot), mine.map((_, index) => index));
    assert.deepEqual(mine.map((stop) => stop.part), ["head", "fork", "lane", "lane", "lane", "lane", "tail", "tail", "tail", "tail"]);
    assert.equal(mine[1].trade, layouts[half].trade);
    assert.deepEqual(mine.filter((stop) => stop.lane).map((stop) => stop.lane), ["a", "a", "b", "b"]);
    assert.ok(mine.filter((stop) => stop.kind === "event").every((stop) => stop.deck));
    assert.equal(mine.at(-1).kind, "corridor", "the corridor closes the half floor");
  }
  assert.equal(stops.length, floorStops.length + config.halfFloors.length * 10);
  assert.equal(stops.at(-1).kind, "boss");
});

test("nextStopIndex walks one route and skips the other", () => {
  const stops = buildStops(config, dealLayouts(config, 7));
  for (const pick of ["a", "b"]) {
    const lanes = Object.fromEntries(config.halfFloors.map((_, half) => [half, pick]));
    const walked = [];
    for (let index = 0; index < stops.length; index = nextStopIndex(stops, index, lanes)) walked.push(stops[index]);
    assert.ok(walked.every((stop) => !stop.lane || stop.lane === pick));
    assert.equal(walked.length, stops.length - config.halfFloors.length * 2);
    assert.equal(walked.filter((stop) => stop.segment === "half").length, config.halfFloors.length * 8, "landing, fork, 2 route stops, merchant, Coffee Break, door, corridor");
  }
  const fork = stops.findIndex((stop) => stop.kind === "fork");
  assert.equal(stops[nextStopIndex(stops, fork, { 0: "b" })].lane, "b");
  assert.equal(nextStopIndex(stops, stops.length - 1, {}), stops.length);
});

test("dealLayouts: deterministic, no consecutive trade, no trade more than twice, varied over 500 seeds", () => {
  assert.deepEqual(dealLayouts(config, 99).map((layout) => layout.id), dealLayouts(config, 99).map((layout) => layout.id));
  assert.deepEqual(dealLayouts(config, 99).map((layout) => layout.id), dealLayouts(config, (half) => stepRng(99, LAYOUT_STEP + half)).map((layout) => layout.id), "an app-passed stepRng gives the same deal");
  const stats = forkTradeStats(config, 500);
  assert.equal(stats.runs, 500);
  assert.equal(stats.sameTradePairs, 0);
  assert.ok(stats.maxPerTradeInRun <= 2);
  assert.equal(Object.keys(stats.layouts).length, config.halfFloorShape.layouts.length, "every layout is dealt");
  const shares = Object.values(stats.trades).map((count) => count / (500 * 6));
  assert.ok(Math.max(...shares) < 0.25, "no trade dominates");
});

test("engine/run is framework-free and never branches on a content id", () => {
  const dir = new URL("../../engine/run/", import.meta.url);
  const ids = new Set([...events.map((event) => event.id), ...config.halfFloorShape.layouts.map((layout) => layout.id), ...config.halfFloors.map((half) => half.id), ...config.rival.variants.map((variant) => variant.id)]);
  for (const file of readdirSync(dir)) {
    const source = readFileSync(new URL(file, dir), "utf8");
    assert.doesNotMatch(source, /from "(?:\.\.\/\.\.\/app|react)|Math\.random|Date\.now/, file);
    for (const literal of source.matchAll(/"([a-z][a-z0-9-]+)"/g)) assert.ok(!ids.has(literal[1]) || ["door", "landing", "errand", "payoff", "office", "notice", "wager"].includes(literal[1]), `${file} names ${literal[1]}`);
  }
});
