// Study-only: plays one seeded First Printing Quick Duel (a Speed-4 fighter v a Speed-3 fighter, picked by stats) and prints
// the turn order and the first Tempo spend, for the explainer's worked example.
import { printingTable, policyFor } from "./common.mjs";
const printing = process.argv[2] ?? "first"; const seed = Number(process.argv[3] ?? 7);
const { data, GameClass } = await printingTable(printing);
const fighters = data.cards.filter((c) => c.cardType === "Character");
const bySpd = (n) => fighters.filter((f) => Number(f.stats?.Speed) === n);
const fast = bySpd(4)[seed % bySpd(4).length], slow = bySpd(3)[seed % bySpd(3).length];
const game = new GameClass(data, { seed, mode: "quick-duel", characters: [fast, slow] });
const result = game.run({ policy: policyFor("certified"), maxSteps: 60000 });
console.log("fast", fast.name, fast.stats, "| slow", slow.name, slow.stats, "| winner", result.winner, "rounds", result.state?.round ?? game.round);
const events = result.events ?? game.events ?? [];
const types = {}; for (const e of events) types[e.type] = (types[e.type] ?? 0) + 1; console.log(types);
let shown = 0;
for (const e of events) {
  if (shown > 6) break;
  if (e.type === "attack" && e.breakdown) { console.log(JSON.stringify({ round: e.round, attacker: e.attacker, attack: e.attack, block: e.block, damage: e.damage, parts: e.breakdown.attackParts, blockParts: e.breakdown.blockParts })); shown++; }
  else if (/order|initiative|honor|round/i.test(e.type)) console.log(JSON.stringify(e).slice(0, 300));
}
