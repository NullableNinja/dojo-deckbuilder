// The Temp contract (lane 28, idea 1 Hiring Round): the run start's rules in engine/ladder/temp-contract.mjs. Seeded
// drafts for both seats, chosen by card data; three hires or two warning slips; abandon = strike; the pay rule off by
// default; and the saved record read safely.
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { loadSecondPrintingGameData } from "../../engine/rules-loader.mjs";
import { draftPool } from "../../engine/run/draft.mjs";
import {
  abandonTempContract, boutDifficulty, contractFighters, contractStatus, draftPick, EMPTY_TEMP_SAVE, fileTempBout, hireMerit, hiresOf,
  newTempContract, NO_TEMP_PAY, opponentAt, opponentDraft, parseBoutId, readTempSave, signedOn, signsAtFullPay, slipsOf, tempBoutSetup,
  tempContractFilter, tempContractProblems, tempPayRule, withContract, withSigned, canKeepCard, keepCard, keepRule,
} from "../../engine/ladder/temp-contract.mjs";

const data = await loadSecondPrintingGameData();
const fighters = contractFighters(data.cards);
const drafted = (seed, slot = 0, extra = {}) => {
  let contract = newTempContract(data, { id: `t${seed}`, fighterId: fighters[seed % fighters.length], seed, ...extra });
  while (contractStatus(contract) === "drafting") contract = draftPick(contract, data, contract.draft.offer[slot % contract.draft.offer.length]);
  return contract;
};

test("a contract drafts 8 picks of 1-of-3 from the table's Market decks, chosen by card data, the same for the same seed", () => {
  const contract = drafted(7, 1);
  assert.equal(contract.draft.picks.length, 8);
  const pool = new Set(draftPool(data.cards, tempContractFilter(data.definition)));
  for (const id of contract.draft.picks) assert.ok(pool.has(id), `${id} is in the pool`);
  assert.deepEqual(drafted(7, 1), contract, "the same seed and picks make the same contract");
  assert.notDeepEqual(drafted(8, 1).draft.picks, contract.draft.picks);
  assert.throws(() => newTempContract(data, { id: "x", fighterId: "not-a-fighter", seed: 1 }), /not a fighter/);
});

test("opponents draft too: seeded, from the same pool, sharper as the bouts climb, never your own fighter", () => {
  const contract = drafted(11);
  const pool = new Set(draftPool(data.cards, contract.draft.filter));
  for (let at = 0; at < 4; at += 1) {
    const opponent = opponentAt(contract, data, at);
    assert.notEqual(opponent, contract.fighterId);
    if (at > 0) assert.notEqual(opponent, opponentAt(contract, data, at - 1), "not the same opponent twice running");
    const deck = opponentDraft(contract, data, at);
    assert.equal(deck.length, 8);
    for (const id of deck) assert.ok(pool.has(id));
    assert.deepEqual(opponentDraft(contract, data, at), deck, "seeded");
  }
  // A Master takes the dearest card of every offer; over many contracts that outspends a Student.
  const byId = data.byId;
  const spend = (difficulty) => [...Array(30).keys()].reduce((sum, seed) => sum + opponentDraft(drafted(seed + 100), data, 0, difficulty).reduce((total, id) => total + (byId.get(id)?.fpCost ?? 0), 0), 0);
  assert.ok(spend("master") > spend("student"), "a Master drafts dearer cards than a Student");
});

test("bouts: the setup carries both drafted decks; three hires or two slips end it; each bout files once", () => {
  let contract = drafted(21);
  const setup = tempBoutSetup(contract, data);
  assert.deepEqual(setup.position.seats[0].deck, contract.draft.picks);
  assert.equal(setup.position.seats[1].deck.length, 8);
  assert.deepEqual(setup.event, { kind: "temp-contract", id: "t21:0" });
  assert.deepEqual(parseBoutId(setup.event.id), { contractId: "t21", at: 0 });
  assert.equal(boutDifficulty(contract), "student");
  contract = fileTempBout(contract, { at: 0, won: true, opponentId: setup.opponentId });
  assert.equal(fileTempBout(contract, { at: 0, won: true, opponentId: setup.opponentId }), contract, "a bout files once");
  assert.equal(boutDifficulty(contract), "certified", "each hire makes the next interview harder");
  contract = fileTempBout(contract, { at: 1, won: false, opponentId: "x" });
  contract = fileTempBout(contract, { at: 2, won: true, opponentId: "x" });
  assert.equal(contractStatus(contract), "fighting");
  contract = fileTempBout(contract, { at: 3, won: true, opponentId: "x" });
  assert.deepEqual([hiresOf(contract), slipsOf(contract), contractStatus(contract)], [3, 1, "won"]);
  assert.throws(() => tempBoutSetup(contract, data), /No bout is open/);
  const fired = [false, false].reduce((next, won, at) => fileTempBout(next, { at, won, opponentId: "x" }), drafted(22));
  assert.equal(contractStatus(fired), "lost");
});

test("walking out is a warning slip and ends the contract, drafting or fighting", () => {
  const drafting = newTempContract(data, { id: "w", fighterId: fighters[0], seed: 5 });
  assert.deepEqual([slipsOf(abandonTempContract(drafting)), contractStatus(abandonTempContract(drafting))], [1, "lost"]);
  const fighting = fileTempBout(drafted(5), { at: 0, won: true, opponentId: "x" });
  const walked = abandonTempContract(fighting);
  assert.deepEqual([hiresOf(walked), slipsOf(walked), contractStatus(walked)], [1, 1, "lost"]);
  assert.equal(abandonTempContract(walked), walked);
});

test("pay: read through the one earn-rule reader; off pays nothing; the daily cap picks full or reduced pay at signing", () => {
  assert.deepEqual(tempPayRule(undefined), NO_TEMP_PAY);
  const rules = (enabled) => ({ ideas: { rules: [{ id: "hiring-round", enabled, grants: { merit: 90 }, fullPayPerDay: 2, afterFullPayShare: 0.5 }] } });
  assert.deepEqual(tempPayRule(rules(false)), NO_TEMP_PAY);
  assert.equal(hireMerit(rules(false), { fullPay: true }), 0, "a switched-off rule pays nothing");
  const rule = tempPayRule(rules(true));
  assert.deepEqual(rule, { perHireMerit: 90, fullPayContractsPerDay: 2, overCapShare: 0.5 });
  assert.equal(signsAtFullPay(rule, 0), true);
  assert.equal(signsAtFullPay(rule, 2), false);
  assert.equal(hireMerit(rules(true), { fullPay: true }), 90);
  assert.equal(hireMerit(rules(true), { fullPay: false }), 45);
  // The live rule in content/packs.json: on, and the per-hire Merit scripts/measure/temp-contract-measure.mjs measured.
  const packs = JSON.parse(readFileSync(new URL("../../content/packs.json", import.meta.url), "utf8"));
  const live = tempPayRule(packs.earnRules);
  // Auto full pay and the Hands-on bonus (earnRules.fullPay, handsOn) raised the Ladder's Merit a minute:
  // scripts/measure/earn-rules-measure.mjs measures 135 a hire, which packs.json follows, held here within 10%.
  assert.ok(Math.abs(live.perHireMerit - 135) <= 13.5, `per hire ${live.perHireMerit}, measured 135`);
  assert.ok(live.fullPayContractsPerDay >= 1 && live.overCapShare < 1, "a daily full-pay cap, so it never out-earns Story");
});

test("the saved record: versioned, malformed parts dropped, the day's count and the career record kept once", () => {
  assert.deepEqual(readTempSave(null), EMPTY_TEMP_SAVE);
  assert.deepEqual(readTempSave({ contract: { version: 9 }, signed: { day: "x" }, record: { hires: -2 } }), EMPTY_TEMP_SAVE);
  assert.ok(tempContractProblems({ version: 1, id: "", draft: null }).length >= 3);
  const contract = drafted(31, 0, { day: 100 });
  let save = withSigned(EMPTY_TEMP_SAVE, contract);
  assert.equal(signedOn(save, 100), 1);
  assert.equal(signedOn(save, 101), 0);
  assert.deepEqual(readTempSave(JSON.parse(JSON.stringify(save))), save, "a saved contract reads back whole");
  const ended = [true, true, true].reduce((next, won, at) => fileTempBout(next, { at, won, opponentId: "x" }), contract);
  save = withContract(save, ended);
  assert.deepEqual(save.record, { contracts: 1, cleared: 1, hires: 3 });
  assert.deepEqual(withContract(save, ended).record, save.record, "an ended contract counts once");
  assert.deepEqual(withContract(save, null).record, save.record, "clearing the desk keeps the record");
});

test("the rules never name a card or a fighter", () => {
  const source = readFileSync(new URL("../../engine/ladder/temp-contract.mjs", import.meta.url), "utf8");
  assert.doesNotMatch(source, /DDB-[A-Z]{3}-/);
});

test("hires are paid through the career's idea-pay door (careerStore.fileIdeaPay), never with an amount of their own", () => {
  const store = readFileSync(new URL("../../app/ladder/hiring/temp-contract-store.ts", import.meta.url), "utf8");
  assert.match(store, /careerStore\.fileIdeaPay\(HIRING_ROUND_RULE,/);
  assert.doesNotMatch(store, /\.grantRewards\(/);
});

test("two or more hires let the player keep one drafted card at contract end, once (owner, Dec 17)", () => {
  const packs = JSON.parse(readFileSync(new URL("../../content/packs.json", import.meta.url), "utf8"));
  const rule = keepRule(packs.earnRules);
  assert.equal(rule.afterWins, 2, "content/packs.json earnRules.ideas hiring-round keepCardAfterWins");
  assert.deepEqual(keepRule({}), { afterWins: 0 }, "no rule keeps nothing");
  const play = (results) => results.reduce((next, won, at) => fileTempBout(next, { at, won, opponentId: "x" }), drafted(31));
  const oneHire = play([true, false, false]);
  assert.equal(contractStatus(oneHire), "lost");
  assert.equal(canKeepCard(oneHire, rule), false, "one hire keeps nothing");
  const twoHires = play([true, false, true, false]);
  assert.equal(contractStatus(twoHires), "lost");
  assert.equal(canKeepCard(twoHires, rule), true, "two hires keep one, even when two slips ended it");
  const cleared = play([true, true, true]);
  assert.equal(canKeepCard(cleared, rule), true);
  assert.equal(canKeepCard(drafted(31), rule), false, "not while the contract is open");
  const card = cleared.draft.picks[2];
  const kept = keepCard(cleared, card);
  assert.equal(kept.kept, card);
  assert.equal(canKeepCard(kept, rule), false, "one card a contract");
  assert.equal(keepCard(kept, cleared.draft.picks[3]), kept, "a second keep changes nothing");
  assert.equal(keepCard(cleared, "not-drafted"), cleared, "only a drafted card");
  assert.equal(canKeepCard(cleared, { afterWins: 0 }), false, "off keeps nothing");
});
