// Screen one rule: printed Speed tiers (SPD4 and SPD2 fighters vs every SPD3 fighter, both seats) and a paired
// +1 SPD / +1 ATK probe under that rule.   node screen.mjs <first|second> <rule> [pairedSeeds=300] [repriceB]
import { writeFileSync } from "node:fs";
import { printingTable, policyFor, play, withStats, pairedSummary, pct } from "../common.mjs";
import { RULES } from "./rules.mjs";
const [printing = "first", ruleKey = "baseline", seedsArg = "300", reprice = ""] = process.argv.slice(2);
const seeds = Number(seedsArg);
const { data, GameClass: Base } = await printingTable(printing);
const GameClass = RULES[ruleKey].make(Base);
const policy = policyFor("certified");
// B re-price: the Speed point moves to the fighter's lower of ATK/DEF (Speed 4) or comes off its higher (Speed 2).
const repriced = (f) => {
  if (!reprice) return f; const s = Number(f.stats.Speed); if (s === 3) return f;
  const atk = Number(f.stats.ATK), def = Number(f.stats.DEF);
  if (s > 3) return withStats(f, atk < def ? { ATK: s - 3 } : { DEF: s - 3 });
  return withStats(f, atk > def ? { ATK: s - 3 } : { DEF: s - 3 });
};
const fighters = data.cards.filter((c) => c.cardType === "Character").map(repriced);
const out = { printing, rule: ruleKey, label: RULES[ruleKey].label, reprice: Boolean(reprice), tiers: {}, paired: {} };
const tier = (s) => fighters.filter((f) => Number(data.cards.find((c) => c.catalogId === f.catalogId && c.cardType === "Character")?.stats.Speed) === s);
for (const odd of [4, 2]) {
  let wins = 0, n = 0, seed = 0;
  // Half the Speed-3 field per fast fighter (a fixed rotating half) keeps the run short; Speed-2 fighters meet all of it.
  const threes = tier(3);
  for (const [ai, a] of tier(odd).entries()) for (const b of threes.filter((_, bi) => odd === 2 || (bi + ai) % 2 === 0)) for (const seat of [0, 1]) {
    seed++;
    const r = play(GameClass, data, { seed: 20000 + seed, mode: "quick-duel", characters: seat === 0 ? [a, b] : [b, a] }, policy);
    if (!r || r.winner === null) continue; n++; if (r.winner === seat) wins++;
  }
  out.tiers[`SPD${odd}vs3`] = { n, winRate: wins / n, se: Math.sqrt((wins / n) * (1 - wins / n) / n) };
}
if (seeds > 0) {
  const rows = { spd: [], ...(process.env.WITH_ATK ? { atk: [] } : {}) };
  for (let seed = 1; seed <= seeds; seed++) {
    const pair = [fighters[seed % fighters.length], fighters[(seed * 7 + 3) % fighters.length]]; const seat = seed % 2;
    const config = { seed, mode: "quick-duel", characters: pair };
    const base = play(GameClass, data, config, policy);
    for (const [k, stats] of [["spd", { Speed: 1 }], ...(process.env.WITH_ATK ? [["atk", { ATK: 1 }]] : [])]) {
      const characters = pair.map((f, i) => (i === seat ? withStats(f, stats) : f));
      rows[k].push({ seat, base, variant: play(GameClass, data, { ...config, characters }, policy) });
    }
  }
  for (const k of Object.keys(rows)) out.paired[k] = pairedSummary(rows[k]);
}
writeFileSync(new URL(`screen-${printing}-${ruleKey}${reprice ? "-repriced" : ""}.json`, import.meta.url), JSON.stringify(out, null, 1));
const t = out.tiers; const p = out.paired;
console.log([printing, ruleKey + (reprice ? "+reprice" : ""), `SPD4v3 ${pct(t.SPD4vs3.winRate)}`, `SPD2v3 ${pct(t.SPD2vs3.winRate)}`, p.spd ? `+1SPD ${pct(p.spd.change)}±${pct(p.spd.margin95)}` : "", p.atk ? `+1ATK ${pct(p.atk.change)}±${pct(p.atk.margin95)}` : ""].join(" | "));
