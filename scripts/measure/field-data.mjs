// Field Data: plays seeded bot games of Quick Duel and files, for every Market card, how often it was bought, how its
// buyers fared, when it was bought, what it did per play, which fighter won most with it and what it was bought
// alongside. The file (generated; commit it): app/data/field-data-second-printing.json, on the Second Printing engine at
// the table a new Quick Duel deals (app/mat/engine-session.ts, current table revision).
// Run: node --experimental-strip-types scripts/measure/field-data.mjs [games=1500] [--printing second-printing]
// Deterministic: seat fighters and game seeds come from the seed alone, so the same rules give the same file.
import { writeFile } from "node:fs/promises";
import { loadGameData } from "../../engine/rules-loader.mjs";
import { difficultyPolicy } from "../../engine/bots/difficulty.mjs";
import { Rng } from "../../engine/rng.mjs";

export const PRINTINGS = Object.freeze({
  "second-printing": { file: "field-data-second-printing.json" },
});
const DEFAULT_PRINTING = "second-printing";
const NOTE = "Bots, not people: read these as the engine's opinion of a card, not a verdict.";
/** A card needs at least this many buyers to be filed: fewer is noise. */
const MIN_BUYERS = 5;

/**
 * The games a printing is measured on: `deal(seed)` plays one seeded Quick Duel to the end with certified bots in both
 * seats and returns { winner, events, cards, fighters }, or null when it did not finish. `data` is the printing's game
 * data (its Market decks and cards).
 */
async function printingTable(printing) {
  const base = await loadGameData();
  const fighters = base.cards.filter((card) => card.cardType === "Character");
  const policy = difficultyPolicy("certified");
  const pick = (seed) => {
    const rng = new Rng(seed * 7919);
    const a = fighters[Math.floor(rng.next() * fighters.length)];
    let b = fighters[Math.floor(rng.next() * fighters.length)];
    if (b === a) b = fighters[(fighters.indexOf(a) + 1) % fighters.length];
    return [a, b];
  };
  // Dealt the way a player's new Quick Duel is: through the session, at the current table.
  const { EngineSession } = await import("../../app/mat/engine-session.ts");
  const { playOut } = await import("../../app/mat/play-out.ts");
  const { withEdition } = await import("../../app/play/editions.ts");
  const table = { ...withEdition({ tempo: true, locations: true, balancedMarket: true, houseRules: [] }, printing), cardPool: null };
  const data = EngineSession.secondPrintingData();
  return {
    data, rulesVersion: `${base.definition.rulesVersion} second-printing`,
    deal(seed) {
      const fighters = pick(seed).map((card) => card.catalogId);
      const session = playOut({ mode: "quick-duel", seed, fighters, humanSeats: [], rulesVersion: "field-data", difficulty: "certified", table, career: false }, { computer: policy });
      return { ...session.game.result(), fighters };
    },
  };
}

/** Play `games` seeded games of a printing and file every Market card with enough buyers. */
export async function measureFieldData({ games, printing = DEFAULT_PRINTING, minBuyers = MIN_BUYERS }) {
  if (!PRINTINGS[printing]) throw new Error(`Unknown printing ${printing}`);
  const { data, rulesVersion, deal } = await printingTable(printing);
  const cards = new Map();
  const entry = (id) => cards.get(id) ?? cards.set(id, { offered: 0, bought: 0, buyerWins: 0, roundSum: 0, played: 0, damage: 0, prevented: 0, hits: 0, byFighter: {}, pairs: {} }).get(id);
  let completed = 0;
  for (let seed = 1; seed <= games; seed += 1) {
    let result;
    try { result = deal(seed); } catch { continue; }
    if (result.winner === null || result.winner === undefined) continue;
    completed += 1;
    for (const stats of result.cards ?? []) {
      const card = entry(stats.id);
      card.offered += stats.offered ?? 0; card.played += stats.played ?? 0; card.damage += stats.damageDealt ?? 0; card.prevented += stats.damagePrevented ?? 0; card.hits += stats.hits ?? 0;
    }
    const bought = [new Set(), new Set()];
    for (const event of result.events ?? []) {
      if (event.type !== "purchase" || !bought[event.player]) continue;
      const card = entry(event.card);
      if (bought[event.player].has(event.card)) continue;
      bought[event.player].add(event.card);
      card.bought += 1; card.roundSum += Number(event.round) || 1;
      const won = event.player === result.winner;
      if (won) card.buyerWins += 1;
      const record = card.byFighter[result.fighters[event.player]] ??= [0, 0];
      record[0] += 1; if (won) record[1] += 1;
    }
    for (const set of bought) for (const id of set) for (const other of set) if (id !== other) { const card = entry(id); card.pairs[other] = (card.pairs[other] ?? 0) + 1; }
  }

  const market = new Set(data.cards.filter((card) => data.definition.economy.market.decks.includes(card.deck)).map((card) => card.catalogId));
  const out = {};
  for (const [id, card] of [...cards].sort(([left], [right]) => left.localeCompare(right))) {
    if (!market.has(id) || card.bought < minBuyers) continue;
    const best = Object.entries(card.byFighter).filter(([, [count]]) => count >= 6).map(([fighter, [count, wins]]) => ({ fighter, games: count, winRate: wins / count })).sort((x, y) => y.winRate - x.winRate || y.games - x.games || x.fighter.localeCompare(y.fighter))[0] ?? null;
    const pair = Object.entries(card.pairs).sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0]))[0];
    out[id] = {
      offered: card.offered, bought: card.bought, buyRate: +(card.bought / Math.max(1, card.offered)).toFixed(3),
      winRate: +(card.buyerWins / card.bought).toFixed(3), avgRound: +(card.roundSum / card.bought).toFixed(1),
      played: card.played, damagePerPlay: card.played ? +(card.damage / card.played).toFixed(2) : 0, preventedPerPlay: card.played ? +(card.prevented / card.played).toFixed(2) : 0,
      bestWith: best ? { fighter: best.fighter, games: best.games, winRate: +best.winRate.toFixed(3) } : null,
      pairedWith: pair ? pair[0] : null,
    };
  }
  return { generated: { games: completed, rulesVersion, printing, policy: "certified bots, both seats", mode: "quick-duel", note: NOTE }, cards: out };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const at = args.indexOf("--printing");
  const printing = at >= 0 ? args[at + 1] : DEFAULT_PRINTING;
  // The games count is the first number that is not the --printing value (with no --printing, any first number).
  const games = Math.max(100, Number.parseInt(args.find((arg, index) => /^\d+$/.test(arg) && !(at >= 0 && index === at + 1)) ?? "1500", 10) || 1500);
  const report = await measureFieldData({ games, printing });
  await writeFile(new URL(`../../app/data/${PRINTINGS[printing].file}`, import.meta.url), `${JSON.stringify(report)}\n`);
  console.log(`Field Data (${printing}): ${report.generated.games} games, ${Object.keys(report.cards).length} cards filed.`);
}
