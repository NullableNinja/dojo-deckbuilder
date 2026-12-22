// Daily Bout v2 (docs/design/daily-bout-v2.md): the rotation shows every collectible card once per cycle, the challenge
// types are data with generic checks, the bout starts from the challenge's position, and meeting the challenge grants
// the card (or its foil) once, through the one reward door, on the day itself only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import config from "../../content/daily-bout.json" with { type: "json" };
import rotation from "../../content/daily-bout-rotation.json" with { type: "json" };
import collectible from "../../content/editions/second-printing/collectible.json" with { type: "json" };
import index from "../../app/data/card-index.json" with { type: "json" };
import { challengePosition, challengeVerdict, cycleOrder, placementOf, rotationEntry, typeFits } from "../../engine/daily/challenge.mjs";
import { applyPosition } from "../../engine/positions.mjs";
import { CHALLENGE_FIGHTER_IDS, challengeAt, challengeBrief, dailyChallenge, rotationSpan } from "../../app/today/daily-challenge.ts";
import { DAILY_EPOCH_DAY } from "../../app/today/daily-bout.ts";
import { fileDailyChallenge, rewardFor } from "../../app/today/daily-reward.ts";
import { createCareerStore, economy } from "../../app/career/career.ts";
import { FIGHTER_CARDS } from "../../app/cards/card-index.ts";
import { ideaPay, EVENT_CARD } from "../../engine/economy/earn-rules.mjs";
import { alreadyPaid } from "../../engine/economy/wallet.mjs";
import { loadSecondPrintingGameData } from "../../engine/rules-loader.mjs";
import { SecondPrintingGame } from "../../engine/game.mjs";

const packs = JSON.parse(readFileSync(new URL("../../content/packs.json", import.meta.url), "utf8"));
const dealt = new Map(index.secondPrinting.runtime.map((card) => [card.catalogId, card]));
const typeById = new Map(config.types.map((type) => [type.id, type]));
const pool = collectible.cards.map((card) => card.catalogId.slice(collectible.keyPrefix.length));
const excluded = new Set(rotation.excluded.map((entry) => entry.catalogId));

// ---- The rotation --------------------------------------------------------------------------

test("every collectible card is in each cycle exactly once, or listed as left out with a reason", () => {
  assert.equal(rotation.poolSize, pool.length);
  for (const [at, cycle] of rotation.cycles.entries()) {
    const ids = cycle.map(([catalogId]) => catalogId);
    assert.equal(ids.length, rotation.cycleLength, `cycle ${at} length`);
    assert.equal(new Set(ids).size, ids.length, `cycle ${at} repeats no card`);
    assert.deepEqual([...ids, ...excluded].sort(), [...pool].sort(), `cycle ${at}: every card shows or is listed as left out`);
    assert.deepEqual(ids, cycleOrder(pool.filter((id) => dealt.has(id)), at).filter((id) => !excluded.has(id)), `cycle ${at} is the seeded shuffle of the dealt pool`);
  }
  for (const entry of rotation.excluded) assert.ok(entry.reason, entry.catalogId);
  assert.ok(excluded.size <= pool.length * 0.1, `at most a tenth of the pool is left out (${excluded.size})`);
});

test("the Card of the Day never shows a Boss Profile: the rotation draws only on collectible cards", () => {
  const roster = JSON.parse(readFileSync(new URL("../../content/bosses/roster.json", import.meta.url), "utf8"));
  const profiles = new Set([...roster.roster.map((entry) => entry.profile), ...packs.unlockables.bosses.starting.map((entry) => entry.catalogId)]);
  assert.ok(profiles.size > 0, "the roster names its Boss Profiles");
  assert.ok(!packs.collection.collectibleDecks.includes(packs.unlockables.bosses.deck), "the Boss Profile deck is not collectible");
  const shown = rotation.cycles.flat().map(([catalogId]) => catalogId);
  assert.deepEqual(shown.filter((id) => profiles.has(id)), [], "no day deals a Boss Profile");
  assert.ok(new Set(shown).size >= pool.length * 0.9, `the rotation shows most of the collection (${new Set(shown).size} of ${pool.length})`);
});

test("a cycle's days never repeat a card, and two cycles run before the first exact repeat", () => {
  const span = rotationSpan();
  assert.equal(span.days, rotation.cycleLength * rotation.cycles.length);
  assert.ok(span.days >= 900, `${span.days} days before the rotation wraps`);
  const first = Array.from({ length: span.cycleLength }, (_, day) => dailyChallenge(DAILY_EPOCH_DAY + day).card.catalogId);
  assert.equal(new Set(first).size, span.cycleLength);
  assert.equal(dailyChallenge(DAILY_EPOCH_DAY + span.days).card.catalogId, first[0], "the rotation wraps");
  const second = dailyChallenge(DAILY_EPOCH_DAY + span.cycleLength);
  assert.notDeepEqual([second.card.catalogId, second.type.id], [first[0], dailyChallenge(DAILY_EPOCH_DAY).type.id], "cycle two opens differently");
});

test("every entry's type fits its card, and the mix uses every type that fits more than a handful of cards", () => {
  const used = new Map();
  for (const cycle of rotation.cycles) for (const [catalogId, typeId, attempt] of cycle) {
    const type = typeById.get(typeId);
    assert.ok(type, typeId);
    assert.ok(typeFits(type, dealt.get(catalogId)), `${typeId} fits ${catalogId}`);
    assert.ok(Number.isInteger(attempt) && attempt >= 0 && attempt < config.rotation.attemptsPerType);
    used.set(typeId, (used.get(typeId) ?? 0) + 1);
  }
  assert.ok(config.types.length >= 6 && config.types.length <= 10, "six to ten challenge types");
  for (const type of config.types) assert.ok(used.has(type.id), `${type.id} is dealt at least once`);
  const total = rotation.cycleLength * rotation.cycles.length;
  for (const [typeId, count] of used) assert.ok(count < total * 0.3, `${typeId} is not more than 30% of days (${count})`);
});

test("a day's bout is the same for everyone: the same card, type, seed and two different fighters", () => {
  for (let day = DAILY_EPOCH_DAY; day < DAILY_EPOCH_DAY + 60; day += 1) {
    const a = dailyChallenge(day);
    assert.deepEqual(a, dailyChallenge(day));
    assert.notEqual(a.fighterId, a.opponentId);
    assert.ok(CHALLENGE_FIGHTER_IDS.includes(a.fighterId) && CHALLENGE_FIGHTER_IDS.includes(a.opponentId));
    assert.equal(rotationEntry(rotation, day - DAILY_EPOCH_DAY).seed, a.seed);
  }
  assert.deepEqual(CHALLENGE_FIGHTER_IDS, FIGHTER_CARDS.map((card) => card.catalogId), "the proof and the browser deal from the same fighters");
});

test("the challenge code never names a card: types are data and checks read printed types and engine records", () => {
  for (const file of ["../../engine/daily/challenge.mjs", "../../app/today/daily-challenge.ts", "../../app/today/daily-reward.ts", "../../content/daily-bout.json"]) {
    assert.doesNotMatch(readFileSync(new URL(file, import.meta.url), "utf8"), /DDB-[A-Z]{3}-/, file);
  }
});

// ---- Setting up and checking a bout ---------------------------------------------------------

const card = (subtype, extra = {}) => ({ catalogId: `X-${subtype}`, subtype, ...extra });

test("placement comes from the card's printed type: a Location is the scene, a Learned Combo is slotted, the rest is held", () => {
  assert.equal(placementOf(card("Location")), "scene");
  assert.equal(placementOf(card("Learned Combo")), "combo");
  assert.equal(placementOf(card("Weapon")), "hand");
  const closer = typeById.get("closer");
  assert.ok(typeFits(closer, card("Attack")));
  assert.ok(!typeFits(closer, card("Kata")));
  assert.ok(!typeFits(typeById.get("double-shift"), card("Location")));
});

test("a challenge's position places the card for the player and sets the opponent's HP", () => {
  assert.deepEqual(challengePosition(typeById.get("double-shift"), card("Attack")), { seats: [{ addHand: ["X-Attack"], deckTop: ["X-Attack"] }, {}] });
  assert.deepEqual(challengePosition(typeById.get("hostile-takeover"), card("Kata")), { seats: [{ addHand: ["X-Kata"] }, { hpBonus: 4 }] });
  assert.deepEqual(challengePosition(typeById.get("kata-drill"), card("Location"), { sceneCopies: 2 }), { scene: ["X-Location", "X-Location"], seats: [{}, { hp: 8 }] });
  assert.deepEqual(challengePosition(typeById.get("field-test"), card("Learned Combo")), { seats: [{ combos: ["X-Learned Combo"] }, {}] });
});

test("positions add to the dealt hand, raise HP, stage the scene and slot a Combo, on a real game", async () => {
  const data = await loadSecondPrintingGameData();
  const pick = (subtype) => data.cards.find((entry) => entry.edition === "second-printing" && entry.subtype === subtype);
  const [attack, location, combo] = [pick("Attack"), pick("Location"), pick("Learned Combo")];
  const game = new SecondPrintingGame(data, { seed: 5 });
  const dealtHand = game.players[0].hand.map((entry) => entry.instanceId);
  const hp = game.players[1].hp;
  applyPosition(game, { scene: [location.catalogId, location.catalogId], seats: [{ addHand: [attack.catalogId], combos: [combo.catalogId] }, { hpBonus: 4 }] });
  assert.deepEqual(game.players[0].hand.slice(0, -1).map((entry) => entry.instanceId), dealtHand, "the dealt hand is kept");
  assert.equal(game.players[0].hand.at(-1).catalogId, attack.catalogId);
  assert.equal(game.players[1].hp, hp + 4);
  assert.equal(game.players[1].maxHp, game.players[1].hp);
  assert.equal(game.currentLocation.catalogId, location.catalogId);
  assert.ok(game.knownCombos(game.players[0]).some((entry) => entry.catalogId === combo.catalogId));
});

const finished = ({ winner = 0, round = 4, events = [], uses = {}, hp = [10, 0], knockedOutBy } = {}) => ({ winner, round, events, players: [{ id: 0, hp: hp[0], cardUses: uses }, { id: 1, hp: hp[1], ...(knockedOutBy ? { knockedOutBy } : {}) }] });
const koBy = (card, player = 0) => ({ player, card });
const strike = (cardId, damage = 3, attacker = 0) => ({ type: "attack", attacker, defender: 1 - attacker, card: cardId, damage });

test("goals are checked from the finished game: wins, uses, the finishing blow, one Attack only, round limits", () => {
  const atk = card("Attack");
  const verdict = (typeId, game) => challengeVerdict(game, 0, typeById.get(typeId), atk);
  assert.equal(verdict("field-test", finished({ uses: { "X-Attack": 1 } })).met, true);
  assert.equal(verdict("field-test", finished({ uses: {} })).met, false, "won without using it");
  assert.equal(verdict("field-test", finished({ winner: 1, uses: { "X-Attack": 3 } })).met, false, "used it and lost");
  assert.equal(verdict("double-shift", finished({ uses: { "X-Attack": 1 } })).parts.find((part) => part.id === "uses").count, 1);
  assert.equal(verdict("closer", finished({ events: [strike("OTHER"), strike("X-Attack")], knockedOutBy: koBy("X-Attack") })).met, true, "its strike took the last HP");
  assert.equal(verdict("closer", finished({ events: [strike("X-Attack"), strike("OTHER")], knockedOutBy: koBy("OTHER") })).met, false, "another card finished it");
  assert.equal(verdict("closer", finished({ hp: [10, 2], events: [strike("X-Attack")] })).met, false, "a win on HP is not a knockout");
  assert.equal(verdict("closer", finished({ events: [strike("X-Attack")] })).met, false, "its hit was not lethal and a status (Ink Blot, Scorch) finished them");
  assert.equal(verdict("closer", finished({ events: [strike("OTHER"), strike("X-Attack", 2)] })).met, false, "its hit was the last strike, but direct HP loss took the last HP");
  assert.equal(verdict("closer", finished({ events: [strike("X-Attack")], knockedOutBy: koBy("X-Attack", 1) })).met, false, "the opponent's own copy of the card does not count");
  assert.equal(verdict("one-trick", finished({ uses: { "X-Attack": 2 }, events: [strike("X-Attack"), strike("X-Attack"), strike("OTHER", 3, 1)] })).met, true, "the opponent's strikes do not count");
  assert.equal(verdict("one-trick", finished({ uses: { "X-Attack": 2 }, events: [strike("X-Attack"), strike("OTHER")] })).met, false);
  assert.equal(verdict("kata-drill", finished({ round: 3, uses: { "X-Attack": 1 } })).met, true);
  assert.equal(verdict("kata-drill", finished({ round: 4, uses: { "X-Attack": 1 } })).met, false, "too slow");
  assert.equal(verdict("hold-the-line", finished({ winner: 1, round: 5, uses: { "X-Attack": 1 } })).met, true, "standing when round 5 started");
  assert.equal(verdict("hold-the-line", finished({ winner: 1, round: 4, uses: { "X-Attack": 1 } })).met, false, "down in round 4");
  const scene = card("Location");
  const sceneUse = { type: "scene-effect", location: "X-Location", player: 0 };
  assert.equal(challengeVerdict(finished({ events: [sceneUse, { ...sceneUse, player: 1 }] }), 0, typeById.get("field-test"), scene).parts[1].count, 1, "a Location's uses are the times it acted for you");
  const combo = card("Learned Combo");
  assert.equal(challengeVerdict(finished({ events: [{ type: "combo-activated", combo: "X-Learned Combo", player: 0 }] }), 0, typeById.get("field-test"), combo).met, true);
});

// ---- The reward door ------------------------------------------------------------------------

test("the daily-bout earn rule grants the event's card, and only that", () => {
  assert.deepEqual(ideaPay(packs.earnRules, "daily-bout"), { [EVENT_CARD]: 1 });
  assert.deepEqual(ideaPay(packs.earnRules, "daily-bout", { practice: true }), {}, "a redo cut pays nothing");
  const rule = packs.earnRules.ideas.rules.find((entry) => entry.id === "daily-bout");
  assert.equal(rule.grants, undefined, "no currency: the bout's own Merit is its match pay");
});

const memory = () => { const data = new Map(); return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)), removeItem: (key) => data.delete(key) }; };
const storeAt = () => createCareerStore({ storage: () => memory(), now: () => new Date("2026-12-18T10:00:00Z"), random: () => 0.5 });
const careerOf = (store) => ({
  owns: (key) => economy.ownedCards(store.get().state).has(key),
  foiled: (key) => economy.ownedFoils(store.get().state).has(key),
  fileIdeaPay: (ruleId, receiptId, usage) => store.fileIdeaPay(ruleId, receiptId, usage),
  wasPaid: (receiptId) => alreadyPaid(store.get().state, receiptId),
});

/** A day whose card a fresh career does not own (and with no round limit), and a finished game that meets it. */
function metDay(store) {
  const career = careerOf(store);
  for (let day = DAILY_EPOCH_DAY; ; day += 1) {
    const challenge = dailyChallenge(day);
    if (rewardFor(career, challenge.card.catalogId) !== "added" || challenge.type.goal.byRound) continue;
    return { day, challenge, game: metGame(challenge) };
  }
}

/** A finished game that meets any challenge without a round limit: a round-5 knockout by the card's strike, used five times. */
function metGame(challenge) {
  const id = challenge.card.catalogId;
  const acted = [1, 2, 3, 4, 5].flatMap(() => [{ type: "scene-effect", location: id, player: 0 }, { type: "combo-activated", combo: id, player: 0 }, strike(id)]);
  return finished({ round: 5, uses: { [id]: 5 }, events: acted, knockedOutBy: koBy(id) });
}

test("meeting the challenge files the card into the collection once, then foils it on a later showing", () => {
  const store = storeAt();
  const { day, challenge, game } = metDay(store);
  const key = `SP:${challenge.card.catalogId}`;
  const setup = { event: { kind: "daily", day } };
  assert.ok(challengeVerdict(game, 0, challenge.type, challenge.card).met);
  const first = fileDailyChallenge(game, setup, 0, day, careerOf(store));
  assert.equal(first.reward, "added");
  assert.ok(economy.ownedCards(store.get().state).has(key));
  assert.equal(fileDailyChallenge(game, setup, 0, day, careerOf(store)).reward, "already", "once per day");
  // The same card on a later day (its next cycle): owned, so it turns foil; after that, it is kept.
  const foil = store.fileIdeaPay("daily-bout", `daily-bout:${day + 1000}`, { card: key });
  assert.ok(foil.eligible);
  assert.ok(economy.ownedFoils(store.get().state).has(key));
  assert.equal(rewardFor(careerOf(store), challenge.card.catalogId), "kept");
});

test("no card for a missed challenge, a bout finished after its day, or a match that is not the Daily Bout", () => {
  const store = storeAt();
  const { day, challenge, game } = metDay(store);
  const career = careerOf(store);
  const owned = economy.ownedCards(store.get().state).size;
  assert.equal(fileDailyChallenge(game, { event: { kind: "daily", day } }, 0, day + 1, career).reward, "late", "the filed clock has moved on");
  assert.equal(fileDailyChallenge(finished({ winner: 1 }), { event: { kind: "daily", day } }, 0, day, career).reward, "none");
  assert.equal(fileDailyChallenge(game, { event: { kind: "contract", day } }, 0, day, career), null);
  assert.equal(economy.ownedCards(store.get().state).size, owned);
});

test("the old free Card of the Day claim is gone; the browser files the challenge through the reward door", () => {
  const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
  assert.doesNotMatch(read("../../app/home/home-card-of-the-day.tsx"), /claimCard|DailyClaim|Draw another/);
  assert.match(read("../../app/today/daily-reward-career.ts"), /careerStore\.fileIdeaPay\(/);
  assert.match(read("../../app/result/match-filing.ts"), /fileChallenge: \(session, seat\) => fileDailyChallenge\(.*localDayNumber\(\)/);
});

test("the rotation's proof attempt is the bout the day deals", () => {
  const challenge = dailyChallenge(DAILY_EPOCH_DAY + 3);
  const [catalogId, typeId, attempt] = rotation.cycles[challenge.cycle][challenge.index];
  assert.deepEqual(challengeAt(challenge.cycle, challenge.index, catalogId, typeId, attempt, challenge.day), challenge);
});

test("every challenge brief names the day's card, filled in from the data (never a bare \"it\")", () => {
  const card = { catalogId: "X", name: "Stapler of Doom", subtype: "Weapon" };
  for (const type of config.types) {
    assert.match(type.brief, /\{card\}/, `${type.id} names the card`);
    const words = challengeBrief({ type, card });
    assert.match(words, /Stapler of Doom/, type.id);
    assert.doesNotMatch(words, /[{}]/, `${type.id}: no placeholder left`);
    assert.doesNotMatch(words.split(/[.:]/)[0], /^\s*(Use it|It )/, `${type.id}: the first line does not open on "it"`);
  }
});

test("a met challenge that files the week's fifth card certifies the binder page when its rule is on", () => {
  const rules = { ...packs.earnRules, ideas: { ...packs.earnRules.ideas, rules: packs.earnRules.ideas.rules.map((rule) => (rule.id === "daily-bout-week" ? { ...rule, enabled: true } : rule)) } };
  const store = createCareerStore({ storage: () => memory(), now: () => new Date("2026-12-18T10:00:00Z"), random: () => 0.5, earnRules: rules });
  const { day, game } = metDay(store);
  const monday = day - ((day + 3) % 7);
  const others = [0, 1, 2, 3, 4, 5, 6].map((offset) => monday + offset).filter((other) => other !== day).slice(0, 4);
  for (const other of others) store.fileIdeaPay("daily-bout", `daily-bout:${other}`, { card: `SP:${dailyChallenge(other).card.catalogId}` });
  const sheets = () => store.get().state.wallet["foil-sheet"] ?? 0;
  const before = sheets();
  assert.equal(fileDailyChallenge(game, { event: { kind: "daily", day } }, 0, day, careerOf(store)).reward, "added");
  assert.equal(sheets(), before + 1, "the fifth card certifies the page: one Foil Sheet");
  assert.ok(alreadyPaid(store.get().state, `daily-bout-week:${monday}`));
});
