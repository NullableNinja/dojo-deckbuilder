// Dual prices for the Durability house rule (docs/durability-house-rule-plan.md, section 2.3; rulings R45 and R46):
// every Second Printing Weapon and Armor prints a permanent price, derived from the generated lifetime table, and a
// smaller Wear price for tables that play Durability. Gear and every other family keep one price.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { COVERAGES, coverageOf, deriveRates, meanUses, meanUsesWithWear, quarter } from "../../scripts/card-authoring/lifetime.mjs";
import { PERMANENT_PRICE_BAND, costByHouseRule, equipmentPriceFindings, permanentPrice, validate, wearPrice, wears } from "../../scripts/card-authoring/standard.mjs";

const readJson = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const model = readJson("../../scripts/card-authoring/lifetime-model.json");
const authored = readJson("../../content/editions/second-printing/source/shared-effects-cards.json");
const dealt = new Map(readJson("../../content/editions/second-printing/cards.json").cards.map((card) => [card.catalogId, card]));
const wearing = authored.filter(wears);

test("the lifetime table is reproducible: its rates are recomputed from the stored histograms", () => {
  const histograms = Object.fromEntries(COVERAGES.map((coverage) => [coverage, model.histograms[coverage].uses]));
  assert.deepEqual(deriveRates(histograms), model.rates);
  for (const coverage of COVERAGES) assert.equal(model.histograms[coverage].uses.reduce((sum, count) => sum + count, 0), model.histograms[coverage].items);
  assert.ok(model.method.matches >= 10000, "at least 10000 seeded matches (every-zone Armor is a rare buy)");
});

test("the lifetime arithmetic: an item that never breaks is used at least as often as one that can", () => {
  const histogram = [2, 3, 0, 5];
  assert.equal(meanUses(histogram), (3 + 15) / 10);
  assert.ok(meanUsesWithWear(histogram, "Flimsy") < meanUsesWithWear(histogram, "Industrial"));
  assert.ok(meanUsesWithWear(histogram, "Industrial") <= meanUses(histogram));
  assert.equal(meanUsesWithWear([0, 4]), 1, "a single use always happens");
  assert.equal(quarter(3.07), 3);
  assert.equal(quarter(2.385), 2.5);
  for (const coverage of COVERAGES) assert.ok(model.rates.riderFactor[coverage] <= 3, "rider factor capped at Gear's x3");
});

test("coverage: a Weapon, or Armor by how many zones it covers, in authoring and engine spellings", () => {
  assert.equal(coverageOf({ subtype: "Weapon", zone: null }), "weapon");
  assert.equal(coverageOf({ subtype: "Defense Equipment", zone: "Mid" }), "oneZone");
  assert.equal(coverageOf({ subtype: "Defense Equipment", zone: "High / Mid" }), "twoZones");
  assert.equal(coverageOf({ subtype: "Defense Equipment", zone: "High, Mid" }), "twoZones");
  assert.equal(coverageOf({ subtype: "Defense Equipment", zone: "Any" }), "anyZone");
});

test("every Weapon and Armor prints the permanent price and carries the Wear price the formulas give", () => {
  assert.equal(wearing.length, 118);
  for (const card of wearing) {
    const permanent = permanentPrice(card).printedAcquisitionCost, wear = wearPrice(card).printedAcquisitionCost;
    assert.equal(card.cost, permanent, `${card.catalogId} permanent price`);
    assert.deepEqual(card.costByHouseRule, { durability: wear }, `${card.catalogId} Wear price`);
    assert.ok(wear >= 1 && wear <= permanent, `${card.catalogId}: 1 <= W <= P`);
    assert.deepEqual(costByHouseRule(card.costCheck), card.costByHouseRule);
  }
});

test("the permanent price uses the lifetime rates; the Wear price is the Quality-based price capped at them", () => {
  assert.ok(wearing.length > 0, "cards that wear, to price");
  let riders = 0;
  for (const card of wearing) {
    const coverage = coverageOf(card), permanent = permanentPrice(card), wear = wearPrice(card);
    assert.equal(permanent.statPerPoint, model.rates.statPerPoint[coverage], card.catalogId);
    for (const ability of permanent.effects.filter((entry) => ["onHit", "onBlock"].includes(entry.when) && entry.lifetimeFactor)) { riders += 1; assert.equal(ability.lifetimeFactor, model.rates.riderFactor[coverage], card.catalogId); }
    assert.ok(wear.statPerPoint <= model.rates.statPerPoint[coverage], `${card.catalogId}: never dearer because it can break`);
    assert.equal(wear.qualityMultiplier, model.wearPrice.qualityMultiplier[card.stats.Quality]);
  }
  assert.ok(riders > 0, "some worn card has an onHit or onBlock rider, so the rider rate was checked");
});

test("the edition pack deals the permanent price and the Wear price wherever the two differ", () => {
  for (const card of authored) {
    const pack = dealt.get(card.catalogId);
    if (!pack || card.starterCopies) continue;
    assert.equal(pack.fpCost, card.cost, card.catalogId);
    const wear = card.costByHouseRule?.durability;
    if (wear !== undefined && wear !== card.cost) assert.deepEqual(pack.fpCostByHouseRule, { durability: wear }, card.catalogId);
    else assert.equal(pack.fpCostByHouseRule, undefined, card.catalogId);
  }
});

test("Gear and every non-wearing family keep one price", () => {
  for (const card of authored.filter((entry) => !wears(entry))) {
    assert.equal(card.costByHouseRule, undefined, card.catalogId);
    assert.equal(card.costCheck.byHouseRule, undefined, card.catalogId);
  }
  assert.ok(authored.some((card) => card.subtype === "Gear"));
});

test("R45 band findings name the band applied; a card with no known rarity is held to the Rare band", () => {
  // Every-zone Armor at DEF 3 (the most Armor may print) is far above any band, whatever the printed cards cost.
  const anyZoneArmor = wearing.find((card) => card.subtype === "Defense Equipment" && card.zone === "Any");
  const outOfBand = { ...anyZoneArmor, rarity: "Common", stats: { ...anyZoneArmor.stats, "Armor DEF": 3 } };
  const findingFor = (card) => equipmentPriceFindings(card).find((finding) => finding.startsWith("R45"));
  assert.match(findingFor(outOfBand), new RegExp(`above the ${outOfBand.rarity} band \\(${PERMANENT_PRICE_BAND[outOfBand.rarity]}\\)`));
  assert.match(findingFor({ ...outOfBand, rarity: undefined }), /above the Rare band \(8\)/);
  const inBand = wearing.find((card) => card.cost <= PERMANENT_PRICE_BAND.Common);
  assert.equal(findingFor(inBand), undefined);
  assert.throws(() => validate(outOfBand), /R45: permanent price \d+ is above the Common band \(7\)/, "the validator refuses it");
});

test("every printed Weapon and Armor is in its band and passes R21 at both prices", () => {
  for (const card of wearing) {
    assert.deepEqual(equipmentPriceFindings(card), [], card.catalogId);
    assert.ok(card.cost <= PERMANENT_PRICE_BAND[card.rarity], `${card.catalogId}: ${card.rarity} band`);
  }
});

test("R21 is read at the Wear price too, unless that price is the minimum 1 or clamped to the permanent price", () => {
  const priced = (permanent, wear, charged = Math.ceil(wear)) => ({ total: permanent, printedAcquisitionCost: Math.ceil(permanent), byHouseRule: { durability: { total: wear, printedAcquisitionCost: charged } } });
  const card = wearing.find((entry) => entry.rarity === "Common");
  assert.deepEqual(equipmentPriceFindings(card, priced(6.5, 4.1)), ["R21: Wear price 4.1 rounds up by 0.9"]);
  assert.deepEqual(equipmentPriceFindings(card, priced(6.5, 0.1, 1)), [], "the minimum price of 1");
  assert.deepEqual(equipmentPriceFindings(card, priced(5.5, 6.1, 6)), [], "clamped down to the permanent price");
  assert.deepEqual(equipmentPriceFindings(card, priced(6.05, 4.5)), ["R21: permanent price 6.05 rounds up by 0.95"]);
});
