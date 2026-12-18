// After the Tempo change (owner decision: Option C). Measures the printed Speed tiers on the engine as built, with the
// study's own harness (common.mjs, the same fighters, seeds and Certified bot as options/screen.mjs).
//   SPEED_SRC=<repo root> node measure-after.mjs <first|second> [pairedSeeds=0]
import { writeFileSync } from "node:fs";
import { printingTable, policyFor, play, withStats, pairedSummary, pct } from "./common.mjs";
const [printing = "first", seedsArg = "0"] = process.argv.slice(2);
const { data, GameClass } = await printingTable(printing);
const policy = policyFor("certified");
const fighters = data.cards.filter((c) => c.cardType === "Character");
const speedOf = (f) => Number(f.stats.Speed);
const tier = (s) => fighters.filter((f) => speedOf(f) === s);
const out = { printing, engine: "Option C as built (turn.tempo)", tiers: {}, paired: {}, tempo: { spends: 0, matches: 0, attack: {}, guard: {} } };
for (const odd of [4, 2]) {
  let wins = 0, n = 0, seed = 0;
  const threes = tier(3);
  for (const [ai, a] of tier(odd).entries()) for (const b of threes.filter((_, bi) => odd === 2 || (bi + ai) % 2 === 0)) for (const seat of [0, 1]) {
    seed++;
    const r = play(GameClass, data, { seed: 20000 + seed, mode: "quick-duel", characters: seat === 0 ? [a, b] : [b, a] }, policy);
    if (!r || r.winner === null) continue; n++; if (r.winner === seat) wins++;
    out.tempo.matches += 1; out.tempo.spends += r.tempo.spends;
  }
  out.tiers[`SPD${odd}vs3`] = { n, winRate: wins / n, se: Math.sqrt((wins / n) * (1 - wins / n) / n) };
}
const seeds = Number(seedsArg);
if (seeds > 0) {
  const rows = [];
  for (let seed = 1; seed <= seeds; seed++) {
    const pair = [fighters[seed % fighters.length], fighters[(seed * 7 + 3) % fighters.length]]; const seat = seed % 2;
    const config = { seed, mode: "quick-duel", characters: pair };
    rows.push({ seat, base: play(GameClass, data, config, policy), variant: play(GameClass, data, { ...config, characters: pair.map((f, i) => (i === seat ? withStats(f, { Speed: 1 }) : f)) }, policy) });
  }
  out.paired.spd = pairedSummary(rows);
}
writeFileSync(new URL(`after-${printing}.json`, import.meta.url), JSON.stringify(out, null, 1));
console.log([printing, `SPD4v3 ${pct(out.tiers.SPD4vs3.winRate)} (n=${out.tiers.SPD4vs3.n})`, `SPD2v3 ${pct(out.tiers.SPD2vs3.winRate)} (n=${out.tiers.SPD2vs3.n})`, `Tempo spends/match ${(out.tempo.spends / out.tempo.matches).toFixed(2)}`, out.paired.spd ? `+1SPD ${pct(out.paired.spd.change)}±${pct(out.paired.spd.margin95)}` : ""].join(" | "));
