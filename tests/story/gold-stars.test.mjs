// Gold Star refinements on the Second Printing (docs/gold-stars-sp.md): which cards can be refined (data, never an ID),
// that a refined copy resolves at its raised stat in seeded Second Printing matches and replays exactly, the one-time
// move of a First Printing Workshop that never loses a Gold Star, and the card face that shows the improvement.
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { loadGameData } from "../../engine/rules-loader.mjs";
import { createSecondPrintingData, SecondPrintingGame } from "../../engine/game.mjs";
import { difficultyPolicy } from "../../engine/bots/difficulty.mjs";
import { buildRefinableCards, readSources, REFINABLE_PATH, serializeRefinable } from "../../scripts/build/build-refinable-cards.mjs";
import { cardRefinement, cleanWorkshop, emptyWorkshop, forStorage, paidUpgrades, refinableCards, refineCard, reprintRefinements, REPRINTED, stampWallet, UPGRADE_RULES } from "../../app/forge/workshop.ts";
import { playerSeatUpgrades, withUpgrades } from "../../app/forge/workshop-table.ts";
import { faceModel, faceSpeech, refinedFace } from "../../app/cards/card-face-model.ts";
import { economy } from "../../app/career/career.ts";
import { resetSaveBackends, saveKey, setSaveBackend } from "../../app/platform/save-store.ts";

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const text = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const data = await loadGameData();
const second = createSecondPrintingData(data, { cards: read("../../content/editions/second-printing/cards.json").cards, programs: read("../../content/editions/second-printing/effects.json").programs, statuses: read("../../content/editions/second-printing/statuses.json") });
const rules = data.upgrades;
const FIGHTERS = second.cards.filter((card) => card.cardType === "Character");
const MARKET = new Set(second.definition.economy.market.decks);
const POWER = "Attack Power";
const optionFor = (card) => rules.cardRefinement.options.find((option) => option.subtype === card.subtype && card.stats?.[option.stat] !== undefined);
const SP_PACK = "combat-v3";
const careerAt = (merit) => ({ ...economy.newCareer({ profileId: "test", createdAt: "2026-12-12T00:00:00.000Z", rngSeed: 1 }), merit });
const meritFor = (level) => economy.levels.find((entry) => entry.level === level).meritTotal;
const digest = (value) => createHash("sha256").update(JSON.stringify(value)).digest("hex").slice(0, 16);

// ---------- Which cards ----------

test("app/data/refinable-cards.json matches its sources (run `npm run cards:index` after changing them)", () => {
  assert.equal(text(`../../${REFINABLE_PATH}`), serializeRefinable(buildRefinableCards(readSources())));
});

test("the Workshop offers exactly the Second Printing Market Attacks and Defenses the engine deals, read from data", () => {
  assert.equal(rules.cardRefinement.printing, "second-printing");
  const engine = second.cards.filter((card) => MARKET.has(card.deck) && optionFor(card)).map((card) => card.catalogId).sort();
  const offered = refinableCards().map((entry) => entry.card.catalogId).sort();
  assert.ok(offered.length >= 100, `${offered.length} cards can be refined`);
  assert.deepEqual(offered, engine, "the app's list is the engine's dealt Market cards with a stat a refinement raises");
  for (const entry of refinableCards()) {
    const card = second.byId.get(entry.card.catalogId);
    assert.equal(entry.stat, Number(card.stats[entry.option.stat]), `${entry.card.catalogId}: the printed stat`);
    assert.equal(entry.option.id, optionFor(card).id);
  }
});

test("every refinable card prints the refined stat as its face's key number (content/fighter-upgrades.json cardRefinement.face)", () => {
  const faces = new Map(read("../../content/editions/second-printing/cards.json").cards.map((card) => [card.catalogId, card]));
  for (const entry of refinableCards()) {
    const power = (faces.get(entry.card.catalogId).rail ?? []).find((cell) => cell.role === "power");
    assert.ok(power, `${entry.card.catalogId} has a key number`);
    assert.equal(Number(power.value), entry.stat, `${entry.card.catalogId}: the badge prints ${entry.option.stat}`);
  }
});

test("nothing in the Gold Star code keys on a card ID or name", () => {
  for (const file of ["app/forge/workshop.ts", "app/forge/workshop-table.ts", "app/cards/use-refined-cards.ts", "app/forge/forge-gold-stars.tsx", "app/cards/refined-mark.tsx", "engine/seat-upgrades.mjs", "scripts/build/build-refinable-cards.mjs"]) {
    assert.doesNotMatch(text(`../../${file}`), /DDB-[A-Z]{3}-|PF-[A-Z]\d|catalogId\s*===\s*["']|\.name\s*===/, file);
  }
});

// ---------- The engine ----------

const refinedTable = (card, seat = 0) => ({ seatUpgrades: [{ seat, commendations: [], refinements: [{ catalogId: card.catalogId, stat: optionFor(card).stat, amount: optionFor(card).amount }] }] });
const pick = (subtype, index) => refinableCards().filter((entry) => entry.card.subtype === subtype).map((entry) => second.byId.get(entry.card.catalogId))[index];

test("a refined Second Printing card is placed once in the opening row and only its owner's copy is raised", () => {
  for (const subtype of ["Attack", "Defense"]) {
    const card = pick(subtype, 3);
    const stat = optionFor(card).stat;
    for (const buyer of [0, 1]) {
      const game = new SecondPrintingGame(second, { seed: 21, characters: [FIGHTERS[0], FIGHTERS[1]], table: refinedTable(card) });
      const copy = game.market.find((candidate) => candidate.catalogId === card.catalogId);
      assert.ok(copy, `${subtype}: in the opening row`);
      game.players[buyer].focus = 99;
      assert.equal(game.buy(game.players[buyer], copy), true);
      assert.equal(Number(copy.stats[stat]), Number(card.stats[stat]) + (buyer === 0 ? 1 : 0), `${subtype}, bought by seat ${buyer}`);
      assert.equal(Boolean(copy.refined), buyer === 0);
    }
    assert.equal(Number(second.byId.get(card.catalogId).stats[stat]), Number(card.stats[stat]), "the catalog never changes");
  }
});

test("the engine refuses a refinement of a card the Second Printing does not deal in its Market, never guesses", () => {
  const starter = data.definition.starterDeck[0].catalogId;
  const notMarket = second.cards.find((card) => !MARKET.has(card.deck) && card.cardType !== "Character").catalogId;
  for (const catalogId of [starter, notMarket, "DDB-NOT-A-CARD-001"]) {
    assert.throws(() => new SecondPrintingGame(second, { seed: 3, characters: [FIGHTERS[0], FIGHTERS[1]], table: { seatUpgrades: [{ seat: 0, refinements: [{ catalogId, stat: POWER, amount: 1 }] }] } }), /seatUpgrades/, catalogId);
  }
});

/**
 * Seeded Second Printing duels with a refined card on seat 0 (each seed refines a different Attack or Defense): every
 * strike made with it reads the refined number, the other seat's copies the printed one, and the setup replays exactly.
 */
test("seeded simulation: refined cards resolve at the raised stat for their owner only, and replay exactly", () => {
  const attacks = refinableCards().filter((entry) => entry.card.subtype === "Attack");
  const defenses = refinableCards().filter((entry) => entry.card.subtype === "Defense");
  const seen = { ownAttack: 0, theirAttack: 0, ownGuard: 0, refinedEvents: 0 };
  for (let seed = 1; seed <= 24; seed += 1) {
    const entry = (seed % 2 ? attacks : defenses)[(seed * 5) % (seed % 2 ? attacks.length : defenses.length)];
    const card = second.byId.get(entry.card.catalogId);
    const printed = entry.stat;
    const config = { seed, characters: [FIGHTERS[seed % FIGHTERS.length], FIGHTERS[(seed * 7 + 3) % FIGHTERS.length]], table: refinedTable(card) };
    const game = new SecondPrintingGame(second, config);
    const run = game.run({ policy: difficultyPolicy("certified"), maxSteps: 60000 });
    seen.refinedEvents += run.events.filter((event) => event.type === "refined").length;
    for (const event of run.events.filter((candidate) => candidate.type === "refined")) assert.equal(event.player, 0, "only the seat that refined it");
    for (const event of run.events.filter((candidate) => candidate.type === "attack")) {
      const part = (parts, label) => parts.find((candidate) => candidate.label === label)?.value;
      if (event.card === card.catalogId && card.subtype === "Attack") {
        assert.equal(part(event.breakdown.attackParts, "Card"), printed + (event.attacker === 0 ? 1 : 0), `seed ${seed}: ${card.catalogId} struck by seat ${event.attacker}`);
        seen[event.attacker === 0 ? "ownAttack" : "theirAttack"] += 1;
      }
      if (event.defense === card.catalogId && card.subtype === "Defense") {
        assert.equal(part(event.breakdown.blockParts, "Guard"), printed + (event.defender === 0 ? 1 : 0), `seed ${seed}: ${card.catalogId} blocking for seat ${event.defender}`);
        if (event.defender === 0) seen.ownGuard += 1;
      }
    }
    // Rebuilt from what a save keeps (its seed and setup), as the mat's resume does (app/mat/engine-session.ts).
    const rebuilt = { seed, mode: game.setup.mode, characters: game.setup.rosters.map((roster) => second.byId.get(roster[0])), table: game.setup.table };
    const again = new SecondPrintingGame(second, rebuilt).run({ policy: difficultyPolicy("certified"), maxSteps: 60000 });
    assert.equal(digest({ events: again.events, winner: again.winner }), digest({ events: run.events, winner: run.winner }), `seed ${seed} replays exactly from its setup`);
    assert.deepEqual(game.setup.table.seatUpgrades, refinedTable(card).seatUpgrades, "the setup records the refinement");
  }
  assert.ok(seen.refinedEvents >= 6, `refined copies were bought (${seen.refinedEvents})`);
  assert.ok(seen.ownAttack >= 2 && seen.ownGuard >= 2, `refined cards were played: ${JSON.stringify(seen)}`);
});

// ---------- The app's tables ----------

test("the player's own Second Printing match carries the refinement; events, shared tables and other printings do not", () => {
  const entry = refinableCards().find((candidate) => candidate.card.subtype === "Attack");
  const profile = { commendations: {}, refinements: [{ catalogId: entry.card.catalogId, option: entry.option.id, at: "x" }], upgradesOn: true };
  assert.deepEqual(playerSeatUpgrades(profile, { printing: SP_PACK })[0].refinements, [{ catalogId: entry.card.catalogId, stat: entry.option.stat, amount: entry.option.amount }]);
  assert.equal(playerSeatUpgrades(profile, {}), null, "a First Printing table (archive replays only) carries nothing");
  assert.ok(withUpgrades("play", { printing: SP_PACK }, profile).seatUpgrades);
  for (const shared of ["daily", "friend", "story-mode", "kata"]) assert.equal(withUpgrades(shared, { printing: SP_PACK }, profile).seatUpgrades, undefined, shared);
});

// ---------- Moving a First Printing Workshop ----------

const v1 = (refinements, extra = {}) => ({
  v: 1,
  grants: [{ source: "story:chapter-parry-1", count: 2, at: "2026-12-11T09:00:00.000Z" }],
  spends: refinements.map(([catalogId, option]) => ({ kind: "refinement", target: catalogId, option, at: "2026-12-11T10:00:00.000Z" })),
  commendations: {}, refinements: refinements.map(([catalogId, option]) => ({ catalogId, option, at: "2026-12-11T10:00:00.000Z" })), upgradesOn: true, ...extra,
});

test("a First Printing refinement whose reprint takes the same improvement is kept, Gold Star still spent on it", () => {
  const [attack, defense] = ["Attack", "Defense"].map((subtype) => refinableCards().find((entry) => entry.card.subtype === subtype));
  const stored = v1([[attack.card.catalogId, "power"], [defense.card.catalogId, "guard"]]);
  const workshop = cleanWorkshop(stored);
  assert.equal(workshop.v, REPRINTED);
  assert.deepEqual(workshop.refinements.map((entry) => entry.catalogId), [attack.card.catalogId, defense.card.catalogId]);
  assert.deepEqual(workshop.reprint, { kept: [attack.card.catalogId, defense.card.catalogId], returned: [] });
  const state = careerAt(meritFor(12));
  const wallet = stampWallet(workshop, state);
  assert.equal(wallet.spent, 2);
  assert.equal(wallet.earned, stampWallet(cleanWorkshop({ ...stored, spends: [], refinements: [] }), state).earned, "Gold Stars earned never change");
  assert.ok(cardRefinement(workshop, attack.card.catalogId));
  assert.equal(paidUpgrades(workshop, state).refinements.length, 2, "both play again");
});

test("a refinement the reprint can't take returns its Gold Star; nothing earned is ever lost", () => {
  const attack = refinableCards().find((entry) => entry.card.subtype === "Attack");
  const location = second.cards.find((card) => !MARKET.has(card.deck) && card.cardType !== "Character").catalogId;
  const stored = v1([[attack.card.catalogId, "power"], [location, "power"], [attack.card.catalogId.replace(/\d+$/, "999"), "guard"]]);
  const state = careerAt(meritFor(12));
  const before = stampWallet(cleanWorkshop({ ...stored, v: REPRINTED, spends: [], refinements: [] }), state).balance;
  const workshop = cleanWorkshop(stored);
  assert.deepEqual(workshop.refinements.map((entry) => entry.catalogId), [attack.card.catalogId]);
  assert.deepEqual(workshop.reprint.returned, [location, attack.card.catalogId.replace(/\d+$/, "999")]);
  assert.equal(workshop.spends.length, 1, "the returned spends are gone, so their Gold Stars are back");
  const wallet = stampWallet(workshop, state);
  assert.equal(wallet.balance, before - 1, "only the kept refinement is paid for");
  assert.equal(wallet.receipts.filter((receipt) => receipt.label.startsWith("Returned at the reprint")).length, 2, "the receipts say why");
});

test("the move runs once: a moved record is stored as version 2 and reads back unchanged", () => {
  const attack = refinableCards().find((entry) => entry.card.subtype === "Attack");
  const moved = cleanWorkshop(v1([[attack.card.catalogId, "power"]]));
  const reread = cleanWorkshop(JSON.parse(JSON.stringify(forStorage(moved))));
  assert.deepEqual(reread, moved);
  assert.equal(reprintRefinements(moved), moved, "idempotent");
  assert.equal(emptyWorkshop().v, REPRINTED, "a new Workshop starts on the Second Printing");
  const fresh = refineCard(emptyWorkshop(), stampWallet(emptyWorkshop(), careerAt(meritFor(12))), attack.card.catalogId, () => true, "x", "v").workshop;
  assert.deepEqual(cleanWorkshop(JSON.parse(JSON.stringify(forStorage(fresh)))).refinements, fresh.refinements, "a Second Printing refinement is never re-checked as a First Printing one");
});

test("the device's Workshop record is moved and written back once, through the storage adapter", async () => {
  const attack = refinableCards().find((entry) => entry.card.subtype === "Attack");
  const data = new Map([[saveKey("paper-fu-forge-workshop-v1"), JSON.stringify(v1([[attack.card.catalogId, "power"]]))]]);
  let writes = 0;
  setSaveBackend("local", () => ({ get length() { return data.size; }, key: (index) => [...data.keys()][index] ?? null, getItem: (key) => data.get(key) ?? null, setItem: (key, value) => { writes += 1; data.set(key, String(value)); }, removeItem: (key) => { data.delete(key); } }));
  try {
    const { workshopNow, WORKSHOP_KEY } = await import("../../app/forge/workshop-store.ts");
    const workshop = workshopNow();
    assert.equal(workshop.v, REPRINTED);
    assert.equal(JSON.parse(data.get(WORKSHOP_KEY)).v, REPRINTED, "written back");
    assert.deepEqual(JSON.parse(data.get(WORKSHOP_KEY)).refinements.map((entry) => entry.catalogId), [attack.card.catalogId]);
    assert.ok(writes >= 1);
  } finally { resetSaveBackends(); }
});

// ---------- The card face ----------

test("a refined copy's face raises its key number and says so; a printed card is unchanged", () => {
  const cards = read("../../content/editions/second-printing/cards.json").cards;
  const entry = refinableCards().find((candidate) => candidate.card.subtype === "Defense");
  const card = cards.find((candidate) => candidate.catalogId === entry.card.catalogId);
  assert.equal(refinedFace(card), card);
  const refined = refinedFace({ ...card, refined: { stat: entry.option.stat, amount: entry.option.amount } });
  const model = faceModel(refined);
  assert.equal(model.key.value, String(entry.stat + 1));
  assert.equal(faceModel(card).key.value, String(entry.stat));
  assert.match(faceSpeech(refined, model), /Improved with a Gold Star: \+1 Guard\./);
  assert.doesNotMatch(faceSpeech(card, faceModel(card)), /Gold Star/);
});

test("the Gold Star mark is brass in both themes, small enough for a hand, and still under reduced motion", () => {
  const css = text("../../app/cards/card-face.css");
  const rule = css.slice(css.indexOf(".pf-face-refined {"), css.indexOf("}", css.indexOf(".pf-face-refined {")));
  assert.match(rule, /var\(--pf-brass/);
  assert.doesNotMatch(rule, /green|#[0-9a-f]{3,6}\b/i, "tokens only, never green");
  assert.match(css, /prefers-reduced-motion: reduce\) \{ \.pf-face-refined \{ transform: none; \}/);
  assert.match(text("../../app/cards/card-face-parts.tsx"), /card\.refined && <span className="pf-face-refined"/);
  assert.doesNotMatch(text("../../app/forge/forge-gold-stars.tsx"), /REFINEMENTS_REACH_MATCHES|Improving cards is paused/, "the pause is over");
  assert.equal(UPGRADE_RULES.cardRefinement.maxPerMatch, 1);
});
