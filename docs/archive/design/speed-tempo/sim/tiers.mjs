// Speed tiers as printed: every Speed-4 and Speed-2 fighter against every Speed-3 fighter, both seats, Tempo on and off.
// Also the same pairs with both Speeds levelled to 3 (stats otherwise as printed) to show what the Speed point buys.
//   node tiers.mjs <first|second>
import { writeFileSync } from "node:fs";
import { printingTable, policyFor, play, setStat, pct } from "./common.mjs";
const printing = process.argv[2] ?? "first";
const { data, GameClass } = await printingTable(printing);
const policy = policyFor("certified");
const fighters = data.cards.filter((c) => c.cardType === "Character");
const tier = (s) => fighters.filter((f) => Number(f.stats.Speed) === s);
const out = {};
for (const odd of [4, 2]) for (const tempo of [true, false]) for (const level of [false, true]) {
  let wins = 0, n = 0, seed = 0;
  for (const a of tier(odd)) for (const b of tier(3)) for (const seat of [0, 1]) {
    seed++;
    const A = level ? setStat(a, "Speed", 3) : a;
    const characters = seat === 0 ? [A, b] : [b, A];
    const r = play(GameClass, data, { seed: 20000 + seed, mode: "quick-duel", characters, table: { tempo } }, policy);
    if (!r || r.winner === null) continue; n++; if (r.winner === seat) wins++;
  }
  const key = `SPD${odd}-vs-SPD3 tempo:${tempo ? "on" : "off"} ${level ? "speed levelled to 3" : "as printed"}`;
  out[key] = { n, winRate: wins / n, se: Math.sqrt((wins / n) * (1 - wins / n) / n) };
  console.log(printing, key, pct(wins / n), `n=${n}`);
}
writeFileSync(new URL(`tiers-${printing}.json`, import.meta.url), JSON.stringify(out, null, 1));
