// Full round robin under one rule: every printed fighter plays every other once in each seat (Certified bot both seats).
// Reports the spread of per-fighter win rates (and how much of it is above the sampling noise) and the win rate per
// printed Speed tier.   node rr.mjs <first|second> <rule> [reprice]
import { writeFileSync } from "node:fs";
import { printingTable, policyFor, play, withStats } from "../common.mjs";
import { RULES } from "./rules.mjs";
const [printing = "first", ruleKey = "baseline", reprice = ""] = process.argv.slice(2);
const { data, GameClass: Base } = await printingTable(printing);
const GameClass = RULES[ruleKey].make(Base);
const policy = policyFor("certified");
const printed = data.cards.filter((c) => c.cardType === "Character");
const repriced = (f) => {
  if (!reprice) return f; const s = Number(f.stats.Speed); if (s === 3) return f;
  const atk = Number(f.stats.ATK), def = Number(f.stats.DEF);
  if (s > 3) return withStats(f, atk < def ? { ATK: s - 3 } : { DEF: s - 3 });
  return withStats(f, atk > def ? { ATK: s - 3 } : { DEF: s - 3 });
};
const fighters = printed.map(repriced);
const wins = fighters.map(() => 0), games = fighters.map(() => 0); let seed = 0;
for (let i = 0; i < fighters.length; i++) for (let j = 0; j < fighters.length; j++) {
  if (i === j) continue; seed++;
  const r = play(GameClass, data, { seed: 30000 + seed, mode: "quick-duel", characters: [fighters[i], fighters[j]] }, policy);
  if (!r || r.winner === null) continue;
  games[i]++; games[j]++; if (r.winner === 0) wins[i]++; else wins[j]++;
}
const rates = fighters.map((_, k) => wins[k] / games[k]);
const mean = rates.reduce((s, v) => s + v, 0) / rates.length;
const sd = Math.sqrt(rates.reduce((s, v) => s + (v - mean) ** 2, 0) / (rates.length - 1));
const noise = Math.sqrt(rates.reduce((s, v, k) => s + v * (1 - v) / games[k], 0) / rates.length);
const byTier = {};
for (const [k, f] of printed.entries()) { const t = `SPD${f.stats.Speed}`; (byTier[t] ??= []).push(rates[k]); }
const tiers = Object.fromEntries(Object.entries(byTier).map(([t, v]) => [t, { fighters: v.length, winRate: v.reduce((s, x) => s + x, 0) / v.length }]));
const sorted = [...rates].sort((a, b) => a - b);
const out = { printing, rule: ruleKey, reprice: Boolean(reprice), gamesPerFighter: games[0], sd, noise, excessSd: Math.sqrt(Math.max(0, sd * sd - noise * noise)), min: sorted[0], max: sorted.at(-1), p10: sorted[4], p90: sorted.at(-5), outside35to65: rates.filter((r) => r < 0.35 || r > 0.65).length, tiers };
writeFileSync(new URL(`rr-${printing}-${ruleKey}${reprice ? "-repriced" : ""}.json`, import.meta.url), JSON.stringify(out, null, 1));
const p = (x) => (x * 100).toFixed(1);
console.log(`RR ${printing} ${ruleKey}${reprice ? "+reprice" : ""} sd ${p(sd)} (excess ${p(out.excessSd)}, noise ${p(noise)}) range ${p(out.min)}-${p(out.max)} outside35-65 ${out.outside35to65} tiers ${Object.entries(tiers).map(([t, v]) => `${t}:${p(v.winRate)}`).join(" ")}`);
