// SPD sweep in mirror matches: both seats play the same roster fighter (seeded by index), the opponent is set to
// Speed 3, the tested seat to Speed 1..6 (alternating seats by seed), Tempo setting on and off.
//   node sweep.mjs <first|second> [seeds=400]
import { writeFileSync } from "node:fs";
import { printingTable, policyFor, play, setStat, pct } from "./common.mjs";
const printing = process.argv[2] ?? "first"; const seeds = Number(process.argv[3] ?? 400);
const { data, GameClass } = await printingTable(printing);
const policy = policyFor("certified");
const fighters = data.cards.filter((c) => c.cardType === "Character");
const OPP = 3; const out = {};
for (const tempo of [true, false]) for (let s = 1; s <= 6; s++) {
  let wins = 0, n = 0, rounds = 0, spendsSeat = 0, spendsOpp = 0;
  for (let seed = 1; seed <= seeds; seed++) {
    const f = fighters[seed % fighters.length]; const seat = seed % 2;
    const characters = [0, 1].map((i) => setStat(f, "Speed", i === seat ? s : OPP));
    const r = play(GameClass, data, { seed: 10000 + seed, mode: "quick-duel", characters, table: { tempo } }, policy);
    if (!r || r.winner === null) continue;
    n++; if (r.winner === seat) wins++; rounds += r.rounds; spendsSeat += r.tempo.bySeat[seat]; spendsOpp += r.tempo.bySeat[1 - seat];
  }
  out[`${tempo ? "on" : "off"}-${s}`] = { tempo, speed: s, n, winRate: wins / n, se: Math.sqrt((wins / n) * (1 - wins / n) / n), rounds: rounds / n, tempoSpendsSeat: spendsSeat / n, tempoSpendsOpp: spendsOpp / n };
  console.log(printing, tempo ? "tempo on " : "tempo off", "SPD", s, "vs 3:", pct(wins / n), `n=${n}`, "spends seat/opp", (spendsSeat / n).toFixed(2), (spendsOpp / n).toFixed(2));
}
writeFileSync(new URL(`sweep-${printing}.json`, import.meta.url), JSON.stringify({ printing, seeds, opponentSpeed: OPP, out }, null, 1));
