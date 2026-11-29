// Field Data: plays seeded bot games of Quick Duel on the canonical engine and files, for every Market card,
// how often it was bought, how its buyers fared, when it was bought, what it did per play, which fighter won
// most with it and what it was bought alongside. Output: app/data/field-data.json (generated; commit it).
// Run: node scripts/field-data.mjs [games=1500]
import { writeFile } from "node:fs/promises";
import { loadGameData } from "../engine/rules-loader.mjs";
import { createModeGame } from "../engine/game-factory.mjs";
import { difficultyPolicy } from "../engine/difficulty.mjs";
import { Rng } from "../engine/rng.mjs";

const games = Math.max(100, Number.parseInt(process.argv[2] ?? "1500", 10) || 1500);
const data = await loadGameData();
const fighters = data.cards.filter((card) => card.cardType === "Character");
const policy = difficultyPolicy("certified");
const cards = new Map();
const entry = (id) => cards.get(id) ?? cards.set(id, { offered: 0, bought: 0, buyerWins: 0, roundSum: 0, played: 0, damage: 0, prevented: 0, hits: 0, byFighter: {}, pairs: {} }).get(id);
let completed = 0;

for (let seed = 1; seed <= games; seed += 1) {
  const rng = new Rng(seed * 7919);
  const a = fighters[Math.floor(rng.next() * fighters.length)];
  let b = fighters[Math.floor(rng.next() * fighters.length)];
  if (b === a) b = fighters[(fighters.indexOf(a) + 1) % fighters.length];
  const game = createModeGame(data, { seed, mode: "quick-duel", characters: [a, b] });
  let result;
  try { result = game.run({ policy, maxSteps: 60000 }); } catch { continue; }
  if (result.winner === null || result.winner === undefined) continue;
  completed += 1;
  for (const stats of result.cards ?? []) {
    const card = entry(stats.id);
    card.offered += stats.offered ?? 0; card.played += stats.played ?? 0; card.damage += stats.damageDealt ?? 0; card.prevented += stats.damagePrevented ?? 0; card.hits += stats.hits ?? 0;
  }
  const bought = [new Set(), new Set()];
  for (const event of result.events ?? []) {
    if (event.type !== "purchase") continue;
    const card = entry(event.card);
    if (bought[event.player].has(event.card)) continue;
    bought[event.player].add(event.card);
    card.bought += 1; card.roundSum += Number(event.round) || 1;
    const won = event.player === result.winner;
    if (won) card.buyerWins += 1;
    const fighter = [a, b][event.player].catalogId;
    const record = card.byFighter[fighter] ??= [0, 0];
    record[0] += 1; if (won) record[1] += 1;
  }
  for (const set of bought) for (const id of set) for (const other of set) if (id !== other) { const card = entry(id); card.pairs[other] = (card.pairs[other] ?? 0) + 1; }
}

const market = new Set(data.cards.filter((card) => data.definition.economy.market.decks.includes(card.deck)).map((card) => card.catalogId));
const out = {};
for (const [id, card] of cards) {
  if (!market.has(id) || card.bought < 5) continue;
  const best = Object.entries(card.byFighter).filter(([, [count]]) => count >= 6).map(([fighter, [count, wins]]) => ({ fighter, games: count, winRate: wins / count })).sort((x, y) => y.winRate - x.winRate || y.games - x.games)[0] ?? null;
  const pair = Object.entries(card.pairs).sort((x, y) => y[1] - x[1])[0];
  out[id] = {
    offered: card.offered, bought: card.bought, buyRate: +(card.bought / Math.max(1, card.offered)).toFixed(3),
    winRate: +(card.buyerWins / card.bought).toFixed(3), avgRound: +(card.roundSum / card.bought).toFixed(1),
    played: card.played, damagePerPlay: card.played ? +(card.damage / card.played).toFixed(2) : 0, preventedPerPlay: card.played ? +(card.prevented / card.played).toFixed(2) : 0,
    bestWith: best ? { fighter: best.fighter, games: best.games, winRate: +best.winRate.toFixed(3) } : null,
    pairedWith: pair ? pair[0] : null,
  };
}
const report = { generated: { games: completed, rulesVersion: data.definition.rulesVersion, policy: "certified bots, both seats", mode: "quick-duel", note: "Bots, not people: read these as the engine's opinion of a card, not a verdict." }, cards: out };
await writeFile(new URL("../app/data/field-data.json", import.meta.url), `${JSON.stringify(report)}\n`);
console.log(`Field Data: ${completed} games, ${Object.keys(out).length} cards filed.`);
