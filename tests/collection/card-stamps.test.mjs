// Card stamps (content/card-stamps.json, engine/economy/card-stamps.mjs): every card playable, a per-card ladder earned in
// matches that pay, styles unlocked rung by rung and the foil at the Gold Seal.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadEconomy } from "../../scripts/lib/economy-inputs.mjs";
import { mergeUsage, nextStamp, recordPlays, stampLadder, stampOf, usageKey } from "../../engine/economy/card-stamps.mjs";

const read = (path) => JSON.parse(readFileSync(new URL(`../../${path}`, import.meta.url), "utf8"));
const stamps = read("content/card-stamps.json");
const ladder = stampLadder(stamps);
const economy = loadEconomy({ packs: read("content/packs.json"), stamps });
const fresh = () => economy.newCareer({ profileId: "t", createdAt: "2026-12-04T00:00:00Z", rngSeed: 9 });

test("the ladder runs Filed → Approved → Certified → Distinguished → Gold Seal, each harder than the last", () => {
  assert.deepEqual(ladder.map((rung) => rung.id), ["filed", "approved", "certified", "distinguished", "gold"]);
  assert.deepEqual(ladder.map((rung) => rung.unlocks), ["proof", "index", "comic", "poster", "foil"]);
  assert.throws(() => stampLadder({ ladder: [{ id: "a", plays: 5, wins: 0 }, { id: "b", plays: 2, wins: 0 }] }), /easier/);
});

test("plays climb a card's ladder; wins count only plays in won matches", () => {
  let usage = {};
  let step = recordPlays(usage, { X: 1 }, false, ladder);
  assert.deepEqual(step.earned.map((entry) => entry.stamp), ["filed"]);
  usage = step.usage;
  step = recordPlays(usage, { X: 24 }, true, ladder);
  assert.deepEqual(step.earned.map((entry) => entry.stamp), ["approved", "certified"]);
  assert.equal(stampOf(step.usage.X, ladder).id, "certified");
  assert.equal(nextStamp(step.usage.X, ladder).rung.id, "distinguished");
  assert.deepEqual(mergeUsage({ X: { plays: 3, wins: 1 } }, { X: { plays: 2, wins: 2 }, Y: { plays: 1, wins: 0 } }), { X: { plays: 3, wins: 2 }, Y: { plays: 1, wins: 0 } });
  assert.equal(usageKey("DDB-ATK-CORE-001", "second-printing"), "SP:DDB-ATK-CORE-001");
});

const receipt = (over) => ({ matchId: `m${Math.random()}`, mode: "quick-duel", table: "vs-bots", result: "win", rounds: 6, difficulty: "certified", promotions: 0, opponents: 1, day: "2026-12-04", at: "2026-12-04T00:00:00Z", ...over });

test("a paying match records the cards played and reports new stamps; Open Dojo records nothing", () => {
  const paid = economy.applyMatchResult(fresh(), receipt({ played: { "DDB-ATK-CORE-001": 2 } }));
  assert.equal(paid.payroll.eligible, true);
  assert.deepEqual(paid.state.usage["DDB-ATK-CORE-001"], { plays: 2, wins: 2 });
  assert.deepEqual(paid.payroll.stamps.map((entry) => entry.stamp), ["filed"]);
  const loan = economy.applyMatchResult(fresh(), receipt({ table: "open-dojo", played: { "DDB-ATK-CORE-001": 2 } }));
  assert.equal(loan.state.usage, undefined);
});

test("a Gold Seal files the card's foil printing", () => {
  const near = { ...fresh(), usage: { "SP:DDB-ATK-CORE-008": { plays: 99, wins: 40 } } };
  const paid = economy.applyMatchResult(near, receipt({ played: { "SP:DDB-ATK-CORE-008": 1 } }));
  assert.ok(paid.payroll.stamps.some((entry) => entry.stamp === "gold"));
  assert.ok(paid.state.foils.includes("SP:DDB-ATK-CORE-008"));
});

test("every card is playable: a career table deals from the full catalog and still pays", async () => {
  const { EngineSession } = await import("../../app/mat/engine-session.ts");
  const { matchReceipt } = await import("../../app/career/career-match.ts");
  EngineSession.careerSource = () => true;
  const session = new EngineSession({ mode: "quick-duel", seed: 4, fighters: ["DDB-CHR-CORE-001", "DDB-CHR-CORE-002"], humanSeats: [0], rulesVersion: "t", table: { tempo: true } });
  assert.equal(session.setup.table.cardPool ?? null, null);
  assert.equal(session.setup.career, true);
  for (let step = 0; step < 900 && session.game.winner === null; step += 1) { session.stepBots(200); const legal = session.legalFor(0); if (legal.length) session.act(legal.find((action) => action.type === "play-attack") ?? legal.at(-1)); else if (session.game.pendingChoice?.playerId === 0) session.choose(session.game.pendingChoice.options[0].id); }
  const paid = matchReceipt(session);
  assert.equal(paid.table, "vs-bots");
  assert.equal(typeof paid.played, "object");
});

test("the cards a seat played are counted by stamp key, never the starter deck", async () => {
  const { cardsPlayed } = await import("../../app/career/career-match.ts");
  const decisions = [
    { kind: "action", action: { type: "play-attack", playerId: 0, cardId: "DDB-ATK-CORE-001#4" } },
    { kind: "action", action: { type: "play-card", playerId: 0, cardId: "DDB-KAT-CORE-002#9" } },
    { kind: "action", action: { type: "play-attack", playerId: 0, cardId: "DDB-ATK-CORE-001#12" } },
    { kind: "action", action: { type: "play-attack", playerId: 0, cardId: "DDB-STA-CORE-003#2" } },
    { kind: "action", action: { type: "play-attack", playerId: 1, cardId: "DDB-ATK-CORE-005#3" } },
    { kind: "action", action: { type: "purchase", playerId: 0, cardId: "DDB-ATK-CORE-007#5" } },
  ];
  assert.deepEqual(cardsPlayed({ decisions, setup: { mode: "quick-duel", table: {} } }, 0), { "DDB-ATK-CORE-001": 2, "DDB-KAT-CORE-002": 1 });
  assert.deepEqual(cardsPlayed({ decisions, setup: { mode: "quick-duel", table: { printing: "combat-v3" } } }, 0), { "SP:DDB-ATK-CORE-001": 2, "SP:DDB-KAT-CORE-002": 1 });
});
