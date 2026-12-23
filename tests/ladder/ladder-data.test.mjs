// Corporate Ladder plan-3 data (docs/ladder-v2/contract.md "Data"): content/field-test.json and
// content/ladder-events.json pass ladder:check, keep today's fields, and carry the owner's decisions.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ladderCheck, oneSentence } from "../../scripts/check/ladder-check.mjs";
import { twistErrors } from "../../engine/run/effects.mjs";
import { flagsSetBy } from "../../engine/run/events.mjs";

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const config = read("../../content/field-test.json");
const { schemaVersion, events } = read("../../content/ladder-events.json");
const deck = (name) => events.filter((event) => event.deck === name);

test("ladder:check passes on the shipped data", () => {
  const report = ladderCheck(config, events);
  for (const section of report.sections) assert.deepEqual(section.errors, [], section.name);
  assert.ok(report.ok);
});

test("deck sizes: office 49 open (+ the world-gated one), landing 14, door 8, wager 6, errand 6, payoff 6, coffee-break 8, notice 5", () => {
  assert.equal(schemaVersion, 1);
  assert.equal(deck("office").filter((event) => !event.requires).length, 49);
  assert.equal(deck("office").length, 50);
  for (const [name, count] of Object.entries({ landing: 14, door: 8, wager: 6, errand: 6, payoff: 6, "coffee-break": 8, notice: 5 })) assert.equal(deck(name).length, count, name);
  assert.ok(deck("coffee-break").every((event) => event.options.length === 3), "Coffee Break menus offer three choices");
  assert.equal(deck("breakroom").length, 0, "the half-floors study's breakroom deck is renamed coffee-break");
  assert.equal(new Set(events.map((event) => event.id)).size, events.length, "event ids are unique across decks");
});

test("office deck: banded, rarity C/U/R, two held back, three second beats, today's ids kept", () => {
  const office = deck("office");
  assert.ok(office.every((event) => ["C", "U", "R"].includes(event.rarity) && event.bands?.length));
  assert.equal(office.filter((event) => Number.isFinite(event.heldBack)).length, 2);
  assert.equal(office.filter((event) => event.options.some((option) => option.then)).length, 3);
  for (const today of config.events) assert.ok(office.some((event) => event.id === today.id), `${today.id} stays in the office deck`);
});

test("effects are { kind } lists; no event effect names a card, fighter or event", () => {
  const text = JSON.stringify(events);
  assert.doesNotMatch(text, /DDB-[A-Z]{3}-/, "no catalog id in an event");
  assert.doesNotMatch(text, /"nextBout"|"edge"|"desk"|"unflag"/, "design-study keys are converted");
  const kinds = new Set();
  const walk = (effects) => { for (const effect of effects ?? []) { kinds.add(effect.kind); if (effect.kind === "gamble") { walk(effect.win); walk(effect.lose); } } };
  const options = (list) => { for (const option of list ?? []) { walk(option.effects); options(option.then?.options); } };
  events.forEach((event) => options(event.options));
  for (const kind of ["hp", "cash", "bout.next", "gamble", "flag.set", "flag.clear"]) assert.ok(kinds.has(kind), kind);
});

test("errands set a flag and a payoff requires it; next-landing errands are never dealt on the last half floor", () => {
  const last = config.halfFloors.at(-1).id;
  for (const errand of deck("errand")) {
    const [flag] = flagsSetBy(errand);
    assert.equal(errand.sets, flag);
    assert.ok(deck("payoff").some((payoff) => payoff.requires?.flag === flag), errand.id);
    if (errand.payoff === "next-landing") assert.ok(errand.places?.length && !errand.places.includes(last), errand.id);
  }
});

test("Building Notices: one plain sentence under 80 characters, seat-only twists", () => {
  for (const notice of deck("notice")) {
    assert.ok(notice.line.length < 80 && oneSentence(notice.line), notice.line);
    assert.match(notice.line, /^Today: /);
    assert.deepEqual(twistErrors(notice.twist), [], notice.id);
  }
  assert.ok(deck("notice").some((notice) => notice.line === "Today: Casual Friday - every fighter starts with +1 Focus."));
  assert.equal(config.buildingNotice.deck, "notice");
});

test("plan 4: half floors count as the floor above (plan 3) and end in a corridor (plan 4), owner decisions in data, today's fields stay", () => {
  assert.equal(config.plan, 4, "plan 4 adds the corridor to every half floor, so plan-3 runs in progress are set aside");
  assert.equal(config.halfFloorShape.tail.at(-1).kind, "corridor");
  assert.equal(config.halfFloors.length, 6);
  assert.deepEqual(config.halfFloors.map((half) => half.after), [0, 1, 2, 3, 4, 5]);
  assert.deepEqual(config.halfFloors.map((half) => half.number), ["1½", "2½", "3½", "4½", "5½", "6½"]);
  assert.equal(config.floors[0].opponentHp, 9, "Floor 1 opponents: 9 HP (docs/ladder-balance.md)");
  assert.equal(config.reputation.opponentHpPerMaxHpGained, 0, "Reputation is off by default (easier band)");
  assert.ok(config.floors.every((floor) => floor.band && floor.boss?.title && config.eliteTwists[floor.eliteTwists]?.length));
  assert.deepEqual(config.infirmary.choices.map((choice) => choice.effects), [
    [{ kind: "hp", amount: 12 }], [{ kind: "maxHp", amount: 1 }, { kind: "hp", amount: 6 }], [{ kind: "shred", from: "starter" }, { kind: "hp", amount: 4 }],
  ]);
  assert.equal(config.rival.lossHpShare, 0.25);
  assert.equal(config.stopKinds.rival.offTheClock, true, "off the clock: no Merit, never charged to the Timesheet (one field, read by the code)");
  assert.equal(config.stopKinds.rival.defaultView, "reel");
  assert.equal(config.bossCases.length, 5);
  assert.ok(config.bossCases.every((entry) => twistErrors(entry).length === 0));
  for (const key of ["events", "boons", "floors", "flavor", "endings", "startingHp", "spareUniforms", "eliteHpBonus", "vendingHpCost"]) assert.ok(key in config, key);
  const orders = config.autoContinue.orders.map((row) => row.id);
  for (const id of ["find", "supply", "vending", "incident", "reroll", "fork", "shop", "infirmary"]) assert.ok(orders.includes(id), id);
  const stops = config.autoContinue.stops.map((row) => row.id);
  for (const id of ["before-rival", "fork"]) assert.ok(stops.includes(id), id);
  assert.equal(config.autoContinue.incidentRule, "safe-above-line");
  for (const key of ["cash", "flag", "edgeFocus", "edgeOpponentHp"]) assert.ok(Number.isFinite(config.autoContinue.findValue[key]), key);
});

test("forks: at least 8 layouts over 5 trades, not always a fight against a quiet route", () => {
  const { layouts } = config.halfFloorShape;
  assert.ok(layouts.length >= 8);
  assert.ok(new Set(layouts.map((layout) => layout.trade)).size >= 5);
  const stamps = layouts.map((layout) => layout.lanes.map((lane) => lane.stamp).sort().join("+"));
  assert.ok(stamps.includes("quiet+quiet"), "two quiet routes with different payoffs");
  assert.ok(stamps.some((pair) => !pair.includes("quiet")), "two risky routes");
  assert.ok(stamps.filter((pair) => pair === "fight+quiet").length < layouts.length / 2, "fight-vs-quiet is the minority");
  assert.ok(layouts.every((layout) => layout.lanes.every((lane) => lane.stops.length === 2)));
});
