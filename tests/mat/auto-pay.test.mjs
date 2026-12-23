// Pay for a match the player partly handed to Auto (docs/auto-battle-plan.md §3.8): Merit is split by the share of
// turns played yourself (all Auto pays allAutoMeritShare, all yours 100%, a straight line between), bonuses scale the
// same way, tickets need at least half the turns yours, card stamps count only your own plays, and a Daily Bout score
// with any Auto turn is marked Assisted. Every number is read from content/packs.json. These are Auto's everyday rate,
// past its full pay (earnRules.fullPay, tests/career/full-pay.test.mjs), so they are played on the base earn rules.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { loadEconomy } from "../../scripts/lib/economy-inputs.mjs";
import { withoutFullPay, withoutHandsOn } from "../helpers/full-pay.mjs";
import { EngineSession } from "../../app/mat/engine-session.ts";
import { matchReceipt, cardsPlayed } from "../../app/career/career-match.ts";
import { dailyResultOf, shareText } from "../../app/today/daily-bout.ts";

const readJson = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const packs = readJson("../../content/packs.json");
const cards = readJson("../../app/data/cards.json").cards;
const economy = loadEconomy({ packs: withoutHandsOn(withoutFullPay(packs)), stamps: null });
const rule = packs.earnRules.autoPlay;
const fresh = () => economy.newCareer({ profileId: "auto-pay", createdAt: "2026-12-11T09:00:00Z", rngSeed: 5 });
const receipt = (control) => ({ matchId: `quick-duel:9:A+B:${JSON.stringify(control ?? null)}`, mode: "quick-duel", table: "vs-bots", result: "win", rounds: 6, difficulty: "certified", promotions: 1, opponents: 1, day: "2026-12-11", at: "2026-12-11T10:00:00Z", ...(control ? { control } : {}) });
const pay = (control) => economy.applyMatchResult(fresh(), receipt(control));

test("the rule is data: all Auto pays 80% (owner, Dec 17; it was 75%), tickets need half the turns yours", () => {
  assert.equal(rule.allAutoMeritShare, 0.8);
  assert.equal(rule.ticketsNeedSelfShare, 0.5);
});

test("Merit is split by the share of turns played yourself, every line and bonus alike, in a straight line", () => {
  const full = pay(null).payroll;
  assert.ok(full.lines.some((line) => line.id === "first-win-of-day"), "the sample match earns a bonus too");
  assert.ok(!full.lines.some((line) => line.id === "auto-share"), "a match played yourself has no Auto line");
  // The straight line from 100% (none on Auto) to allAutoMeritShare (all of them): 80% here.
  const line = (autoTurns) => rule.allAutoMeritShare + (1 - rule.allAutoMeritShare) * ((8 - autoTurns) / 8);
  assert.deepEqual([0, 2, 4, 6, 8].map((turns) => Math.round(line(turns) * 1000) / 1000), [1, 0.95, 0.9, 0.85, 0.8]);
  for (const [autoTurns, rate] of [0, 2, 4, 6, 8].map((turns) => [turns, turns ? line(turns) : 1])) {
    const { payroll, state } = pay(autoTurns ? { turns: 8, autoTurns } : null);
    for (const line of full.lines) {
      const scaled = payroll.lines.find((entry) => entry.id === line.id);
      assert.equal(scaled.merit, Math.round(line.merit * rate), `${autoTurns} of 8 on Auto: ${line.id}`);
    }
    if (!autoTurns) continue;
    const share = payroll.lines.find((line) => line.id === "auto-share");
    assert.deepEqual({ turns: share.turns, autoTurns: share.autoTurns, rate: share.rate, merit: share.merit }, { turns: 8, autoTurns, rate, merit: 0 });
    assert.deepEqual(state.receipts.at(-1).control, { turns: 8, autoTurns }, "the receipt records the split");
  }
});

test("tickets and stubs need at least half the turns played yourself; Merit has no daily cap", () => {
  const full = pay(null).payroll;
  assert.ok(full.tickets + full.stubs > 0);
  const half = pay({ turns: 8, autoTurns: 4 }).payroll;
  assert.equal(half.tickets, full.tickets);
  assert.equal(half.stubs, full.stubs);
  const mostlyAuto = pay({ turns: 8, autoTurns: 5 }).payroll;
  assert.equal(mostlyAuto.tickets + mostlyAuto.stubs, 0);
  assert.ok(mostlyAuto.merit > 0);
  assert.ok(!mostlyAuto.lines.some((line) => line.id === "daily-cap"));
  const nonsense = pay({ turns: 8, autoTurns: 99 }).payroll;
  assert.equal(nonsense.lines.find((line) => line.id === "auto-share").autoTurns, 8, "a split never claims more Auto turns than turns");
});

test("a match on the mat files its Auto split, and card stamps count only the cards the person played", () => {
  EngineSession.cardPoolSource = () => null;
  EngineSession.careerSource = () => true;
  const fighters = cards.filter((card) => card.cardType === "Character").map((card) => card.catalogId);
  const session = new EngineSession({ mode: "quick-duel", seed: 77, fighters: [fighters[3], fighters[8]], humanSeats: [0], rulesVersion: "test", difficulty: "certified", career: true });
  // The person plays the opening (the engine's own default moves), then hands the seat to Auto for the rest.
  for (let guard = 0; guard < 4000 && !session.over && session.game.round < 3; guard += 1) {
    if (!session.personToAct()) { session.stepBots({ maxSteps: 1 }); continue; }
    if (session.game.pendingChoice) session.choose(session.game.defaultChoice().optionId);
    else session.act(session.game.defaultAction(session.legalFor(0)));
  }
  session.setController(0, { kind: "auto", style: "offensive" });
  assert.ok(session.runToEnd());
  const match = matchReceipt(session);
  const split = session.turnSplit();
  assert.ok(split.autoTurns > 0 && split.autoTurns < split.turns);
  assert.deepEqual(match.control, split);
  assert.equal(match.table, "vs-bots", "an Auto split files on the usual table");
  const everything = cardsPlayed({ setup: session.setup, game: session.game, decisions: session.decisions }, 0);
  const mine = cardsPlayed(session, 0);
  const total = (played) => Object.values(played).reduce((sum, count) => sum + count, 0);
  assert.ok(total(mine) < total(everything), "Auto's plays earn no stamps");
  assert.deepEqual(match.played, mine);
  assert.equal(matchReceipt(session, { auto: true }).control, undefined, "the Ladder's one-tap auto-battle keeps its own table");
});

test("a Daily Bout score with any Auto turn is marked Assisted, on the result and its share text", () => {
  const game = { winner: 0, round: 4, events: [{ type: "attack", round: 1, attacker: 0, defender: 1, damage: 3 }], players: [{ id: 0, hp: 9, character: { catalogId: "A" } }, { id: 1, hp: 0, character: { catalogId: "B" } }] };
  const setup = { event: { kind: "daily", day: 20431 }, fighters: ["A", "B"] };
  const plain = dailyResultOf(game, setup, 0);
  const assisted = dailyResultOf(game, setup, 0, { assisted: true });
  assert.equal(plain.assisted, undefined);
  assert.equal(assisted.assisted, true);
  const names = { fighter: "Fighter", opponent: "Opponent" };
  assert.doesNotMatch(shareText(plain, names, "https://example.test"), /Assisted/);
  assert.match(shareText(assisted, names, "https://example.test"), /WON in 4 rounds · 9 HP to spare · Assisted/);
});
