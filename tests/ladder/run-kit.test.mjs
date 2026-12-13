// The run kit (app/ladder/run-kit.ts), shared by the Corporate Ladder and Story Mode: the Ladder deals exactly what the
// snapshot recorded (tests/fixtures/ladder-offers.json, re-recorded when every run began dealing the Second Printing,
// cut-over M12 step 4a), seeds are stable, and a kit reaches the real engine through an engine position.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { boutSetup, eliteReward, endingFor, incidentFor, isFight, newRun, offersFor, opponentFor, rerollOffers, shreddable, stopsFor } from "../../app/ladder/ladder-run.ts";
import { afterBout, canAfford, dealCardOffers, dealShredOffers, grantReroll, keyedRng, offerRng, RUN_EQUIPMENT, RUN_MARKET, pickWeighted, seatPosition, seedFromText, spendReroll, stepRng, stepUp, takeOfferInto } from "../../app/ladder/run-kit.ts";
import { reviewFor } from "../../app/today/quarterly-review.ts";
import { EngineSession } from "../../app/mat/engine-session.ts";
import { FIGHTERS as RUN_FIGHTERS } from "../../app/ladder/run-kit.ts";
import { pinRoster } from "../fixtures/base-roster.mjs";

// The fixture roster (the base 41): seeded Ladder runs deal opponents from it, so a fighter dropped in
// content/additions/ never moves a recorded run. Real play deals every fighter.
pinRoster(RUN_FIGHTERS);

const FIXTURE = JSON.parse(readFileSync(new URL("../fixtures/ladder-offers.json", import.meta.url), "utf8"));
const brief = (list) => list.map(({ text, ...offer }) => offer);

// Plan 3 keeps the floors' draws: a floor stop's seeded draws are keyed on its plan-2 number, so the half floors between
// floors change no find, opponent or elite reward (tests/ladder/ladder-walk.test.mjs covers the half floors).
test("Ladder parity: every floor stop's seeded offer, incident, opponent, elite reward, bout setup and ending is unchanged", () => {
  // The fixture includes the day's Building Notice, selected by local calendar date.
  const startedAt = new Date(2026, 11, 6, 12).toISOString();
  for (const { seed, endings, stops } of FIXTURE.seeds) {
    let base = newRun(FIXTURE.fighter, seed, startedAt);
    if (seed % 2) base = { ...base, added: ["DDB-ATK-CORE-001"], removed: [shreddable(base)[0]], hp: 17 };
    const floorStops = stopsFor(base).flatMap((stop, index) => (stop.segment === "floor" ? [{ stop, index }] : []));
    assert.equal(stops.length, floorStops.length, "the floor plan is the one the snapshot was taken on");
    assert.deepEqual({ won: endingFor({ ...base, status: "won" }), lost: endingFor({ ...base, status: "lost" }) }, endings, `seed ${seed} endings`);
    stops.forEach((expected, at) => {
      const { stop, index } = floorStops[at];
      const run = { ...base, stop: index };
      const where = `seed ${seed}, stop ${index}`;
      assert.equal(stop.kind, expected.kind, where);
      const offers = offersFor(run);
      if (expected.offers) {
        assert.deepEqual(brief(offers), expected.offers, `${where} offers`);
        assert.deepEqual(brief(offersFor(rerollOffers(run))), expected.rerolled, `${where} rerolled offers`);
      } else assert.equal(offers.length, 0, where);
      const incident = incidentFor(run);
      assert.deepEqual(incident ? { id: incident.id, choices: incident.choices.map(({ label, ...choice }) => choice) } : undefined, expected.incident, `${where} incident`);
      assert.equal(opponentFor(run), expected.opponent, `${where} opponent`);
      assert.equal(eliteReward(run), expected.eliteReward, `${where} elite reward`);
      if (isFight(stop.kind)) {
        const setup = boutSetup(run);
        assert.deepEqual(at === 0 ? setup : { seed: setup.seed, difficulty: setup.difficulty, opponentHp: setup.position.seats[1].hp, event: setup.event.id }, expected.boutSetup, `${where} bout setup`);
      }
    });
  }
});

test("seeds: FNV-1a gives the Quarterly Review's week seeds, and keyed generators are stable and distinct", () => {
  assert.equal(seedFromText("quarterly-review:2026-W49"), 3269789130, "the value the Quarterly Review used before the move");
  assert.deepEqual(reviewFor("2026-W49"), reviewFor("2026-W49"));
  assert.equal(seedFromText(""), 2166136261);
  const a = keyedRng(42, "DDB-CHR-CORE-006:stretch-1");
  const b = keyedRng(42, "DDB-CHR-CORE-006:stretch-1");
  assert.equal(a.next(), b.next());
  assert.notEqual(keyedRng(42, "DDB-CHR-CORE-006:stretch-1").next(), keyedRng(42, "DDB-CHR-CORE-006:stretch-2").next());
  assert.equal(keyedRng(7, "x", 3).next(), stepRng(7, seedFromText("x"), 3).next());
});

test("weighted draws are distinct and never more than there are; the run market is the Second Printing's", () => {
  const items = [{ id: "a", weight: 5 }, { id: "b", weight: 1 }, { id: "c", weight: 0.5 }];
  const drawn = pickWeighted(stepRng(1, 1), items, 5);
  assert.equal(drawn.length, 3);
  assert.equal(new Set(drawn).size, 3);
  const secondPrinting = new Set(JSON.parse(readFileSync(new URL("../../content/editions/second-printing/runtime.json", import.meta.url), "utf8")).cards.map((card) => card.catalogId));
  assert.ok(RUN_MARKET.length > 100);
  assert.ok(RUN_MARKET.every((card) => secondPrinting.has(card.catalogId) && ["Technique", "Item"].includes(card.cardType)));
  assert.ok(RUN_EQUIPMENT.every((card) => ["Weapon", "Gear", "Defense Equipment"].includes(card.subtype)));
  const offers = dealCardOffers(stepRng(3, 2), 3, { vendingCost: 4 });
  assert.equal(new Set(offers.map((offer) => offer.catalogId)).size, 3);
  assert.ok(offers.every((offer) => offer.cost === 4 && !offer.label.startsWith("Requisition")));
  assert.equal(stepUp("student"), "certified");
  assert.equal(stepUp("master"), "master");
});

test("afterBout: a win patches up half of what it cost, a loss spends the Spare Uniform, then knocks the run out", () => {
  const kit = { hp: 20, maxHp: 25, added: [], removed: [], focus: 0, equipment: [], picks: [], spares: 1 };
  assert.deepEqual(afterBout(kit, { won: true, hpAfter: 10 }, { winHealShareOfLost: 0.5 }), { kit: { ...kit, hp: 15 }, outcome: "won" });
  assert.equal(afterBout(kit, { won: true, hpAfter: 24 }, { winHealShareOfLost: 0.5 }).kit.hp, 24, "healing cards: nothing lost, nothing patched");
  const spare = afterBout(kit, { won: false, hpAfter: 0 }, { winHealShareOfLost: 0.5 });
  assert.equal(spare.outcome, "spare");
  assert.deepEqual([spare.kit.hp, spare.kit.spares], [13, 0]);
  assert.equal(afterBout(spare.kit, { won: false, hpAfter: 0 }, { winHealShareOfLost: 0.5 }).outcome, "out");
  assert.equal(canAfford({ hp: 4 }, { boon: "requisition", label: "", text: "", cost: 4 }), false);
  const took = takeOfferInto(kit, { boon: "vitamins", label: "", text: "" });
  assert.deepEqual([took.maxHp, took.hp], [28, 23]);
  const spent = spendReroll({ ...kit, rerolls: 1 }, "space-3");
  assert.deepEqual([spent.rerolls, spent.rerolled["space-3"]], [0, 1]);
  assert.equal(spendReroll(spent, "space-3"), spent, "none left");
  assert.equal(grantReroll(spent, 2).rerolls, 1);
  assert.equal(grantReroll(grantReroll(spent, 2), 2).rerolls, 1, "never past the cap");
});

test("seatPosition builds a real engine session with the kit's HP, Max HP, Focus, Equipment and deck", () => {
  const kit = { hp: 18, maxHp: 27, added: ["DDB-ATK-CORE-001"], removed: [], focus: 1, equipment: ["DDB-WPN-CORE-001"], picks: [] };
  const seat = seatPosition(kit, { focus: 1, deck: ["DDB-ATK-CORE-002"] });
  const session = new EngineSession({ mode: "quick-duel", seed: 11, fighters: ["DDB-CHR-CORE-001", "DDB-CHR-CORE-006"], humanSeats: [0], rulesVersion: "test", position: { seats: [seat, { hp: 20, maxHp: 20 }] }, table: { cardPool: null } });
  const me = session.game.players[0];
  assert.deepEqual([me.hp, me.maxHp, me.focus], [18, 27, 2]);
  assert.ok(me.equipment.some((card) => card.catalogId === "DDB-WPN-CORE-001"));
  const everything = [...me.deck, ...me.hand].map((card) => card.catalogId);
  assert.ok(everything.includes("DDB-ATK-CORE-001") && everything.includes("DDB-ATK-CORE-002"));
  assert.deepEqual(kit.added, ["DDB-ATK-CORE-001"], "the extras are for one bout only");
});

test("offer generators: offerRng is the Ladder's stop salt and a fresh one per reroll; shred offers are distinct starters", () => {
  const draw = (rng) => Array.from({ length: 4 }, () => rng.next());
  assert.deepEqual(draw(offerRng(9, 3, 1, 2)), draw(stepRng(9, 3, 1002)), "the Ladder's stop, salt 2 + 1000 per reroll");
  assert.deepEqual(draw(offerRng(9, "page:t0-1:supply", 2)), draw(keyedRng(9, "page:t0-1:supply", 2000)));
  assert.notDeepEqual(draw(offerRng(9, "page:t0-1:supply", 0)), draw(offerRng(9, "page:t0-1:supply", 1)));
  const offers = dealShredOffers({ removed: [] }, stepRng(4, 1), 3);
  assert.equal(offers.length, 3);
  assert.equal(new Set(offers.map((offer) => offer.catalogId)).size, 3);
  assert.ok(offers.every((offer) => offer.boon === "shred"));
});
