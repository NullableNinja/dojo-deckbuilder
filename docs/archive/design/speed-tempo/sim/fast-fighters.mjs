// The Speed-4 fighters one by one (for the per-card re-pricing pass): each against every Speed-3 fighter, both seats,
// on the engine as built, with the study's harness. Fighters are picked by printed stats; the catalog IDs and names are
// only printed in the report.   SPEED_SRC=<repo root> node fast-fighters.mjs <first|second>
import { writeFileSync } from "node:fs";
import { printingTable, policyFor, play, pct } from "./common.mjs";
const [printing = "second"] = process.argv.slice(2);
const { data, GameClass } = await printingTable(printing);
const policy = policyFor("certified");
const fighters = data.cards.filter((c) => c.cardType === "Character");
const threes = fighters.filter((f) => Number(f.stats.Speed) === 3);
const rows = [];
let seed = 0;
for (const fast of fighters.filter((f) => Number(f.stats.Speed) === 4)) {
  let wins = 0, n = 0;
  for (const b of threes) for (const seat of [0, 1]) {
    seed++;
    const r = play(GameClass, data, { seed: 30000 + seed, mode: "quick-duel", characters: seat === 0 ? [fast, b] : [b, fast] }, policy);
    if (!r || r.winner === null) continue; n++; if (r.winner === seat) wins++;
  }
  rows.push({ catalogId: fast.catalogId, name: fast.name, stats: { HP: fast.stats.HP, ATK: fast.stats.ATK, DEF: fast.stats.DEF, Speed: fast.stats.Speed }, n, winRate: wins / n });
}
writeFileSync(new URL(`fast-fighters-${printing}.json`, import.meta.url), JSON.stringify(rows, null, 1));
for (const row of rows) console.log(`${row.catalogId} ${row.name} | ATK ${row.stats.ATK} DEF ${row.stats.DEF} SPD ${row.stats.Speed} | ${pct(row.winRate)}% (n=${row.n})`);
