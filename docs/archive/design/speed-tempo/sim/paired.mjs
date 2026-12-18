// Paired probe: each seed is one Quick Duel between two roster fighters (seeded picks), the changed seat alternates by
// seed, and every seed is played once as printed and once per variant with the same Certified bot in both seats.
//   node paired.mjs <first|second> [seeds=500]
import { writeFileSync } from "node:fs";
import { printingTable, policyFor, play, withStats, variantClass, pairedSummary, pct } from "./common.mjs";
const printing = process.argv[2] ?? "first"; const seeds = Number(process.argv[3] ?? 500);
const { data, GameClass } = await printingTable(printing);
const policy = policyFor("certified");
const fighters = data.cards.filter((c) => c.cardType === "Character");
const VARIANTS = {
  spd: { label: "+1 SPD (everything Speed touches)", stats: { Speed: 1 } },
  atk: { label: "+1 ATK", stats: { ATK: 1 } },
  def: { label: "+1 DEF", stats: { DEF: 1 } },
  hp: { label: "+1 max HP", kind: "hp" },
  initiative: { label: "+1 SPD for turn order only", kind: "initiative" },
  tempo: { label: "+1 SPD for Tempo Advantage only", kind: "tempo" },
  spdNoTempo: { label: "+1 SPD with the Tempo table setting off (base also off)", stats: { Speed: 1 }, table: { tempo: false }, baseKey: "baseOff" },
  spd2: { label: "+2 SPD", stats: { Speed: 2 } },
};
const rows = Object.fromEntries(Object.keys(VARIANTS).map((k) => [k, []]));
const baseGames = []; const offGames = [];
for (let seed = 1; seed <= seeds; seed++) {
  const pair = [fighters[seed % fighters.length], fighters[(seed * 7 + 3) % fighters.length]];
  const seat = seed % 2;
  const config = { seed, mode: "quick-duel", characters: pair };
  const base = play(GameClass, data, config, policy);
  const baseOff = play(GameClass, data, { ...config, table: { tempo: false } }, policy);
  const speeds = pair.map((f) => Number(f.stats.Speed));
  baseGames.push({ seed, seat, speeds, result: base, stats: pair.map((f) => f.stats) });
  offGames.push({ seed, speeds, result: baseOff });
  for (const [key, v] of Object.entries(VARIANTS)) {
    const characters = pair.map((f, i) => (i === seat && v.stats ? withStats(f, v.stats) : f));
    const Cls = v.kind ? variantClass(GameClass, seat, v.kind) : GameClass;
    const variant = play(Cls, data, { ...config, characters, ...(v.table ? { table: v.table } : {}) }, policy);
    rows[key].push({ seat, base: v.baseKey === "baseOff" ? baseOff : base, variant });
  }
  if (seed % 100 === 0) console.error(printing, seed);
}
const summary = Object.fromEntries(Object.entries(rows).map(([k, r]) => [k, { label: VARIANTS[k].label, ...pairedSummary(r) }]));
// Context from the as-printed games.
const fasterWins = (games) => { const d = games.filter((g) => g.result && g.result.winner !== null && g.speeds[0] !== g.speeds[1]); return { n: d.length, fasterWinRate: d.filter((g) => g.speeds[g.result.winner] > g.speeds[1 - g.result.winner]).length / d.length }; };
const valid = baseGames.filter((g) => g.result);
const context = {
  equalPrintedSpeedShare: valid.filter((g) => g.speeds[0] === g.speeds[1]).length / valid.length,
  fasterFighterWinsTempoOn: fasterWins(baseGames), fasterFighterWinsTempoOff: fasterWins(offGames),
  roundsTempoOn: valid.reduce((s, g) => s + g.result.rounds, 0) / valid.length,
  roundsTempoOff: offGames.filter((g) => g.result).reduce((s, g) => s + g.result.rounds, 0) / offGames.filter((g) => g.result).length,
  tempoSpendsPerMatch: valid.reduce((s, g) => s + g.result.tempo.spends, 0) / valid.length,
  tempoAttackSpendsPerMatch: valid.reduce((s, g) => s + g.result.tempo.attackSpends, 0) / valid.length,
  tempoGuardSpendsPerMatch: valid.reduce((s, g) => s + g.result.tempo.guardSpends, 0) / valid.length,
  tempoCrossedHitLinePerMatch: valid.reduce((s, g) => s + g.result.tempo.crossedLine, 0) / valid.length,
  matchesWithAnyTempo: valid.filter((g) => g.result.tempo.spends > 0).length / valid.length,
  equalSpeedMatchesWithTempo: valid.filter((g) => g.speeds[0] === g.speeds[1] && g.result.tempo.spends > 0).length / Math.max(1, valid.filter((g) => g.speeds[0] === g.speeds[1]).length),
  errors: baseGames.length - valid.length,
};
writeFileSync(new URL(`paired-${printing}.json`, import.meta.url), JSON.stringify({ printing, seeds, summary, context }, null, 1));
for (const [k, s] of Object.entries(summary)) console.log(printing, k.padEnd(11), `${pct(s.change).padStart(5)} ±${pct(s.margin95)}  n=${s.n} flips +${s.flippedToWin}/-${s.flippedToLoss}`);
console.log(JSON.stringify(context));
