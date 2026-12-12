// Sanity check that each candidate rule fires: counts winners on a few tier games and Focus gains / Tempo sizes.
import { printingTable, policyFor, play } from "../common.mjs";
import { RULES } from "./rules.mjs";
const printing = process.argv[2] ?? "first";
const { data, GameClass: Base } = await printingTable(printing);
const f = data.cards.filter((c) => c.cardType === "Character");
const fast = f.filter((c) => c.stats.Speed === "4"), mid = f.filter((c) => c.stats.Speed === "3");
for (const key of ["baseline", "A-lead", "A-focus", "C-init"]) {
  const G = RULES[key].make(Base); const winners = []; let tempoSum = 0, tempoN = 0;
  for (let s = 0; s < 6; s++) {
    const g = new G(data, { seed: 20000 + s, mode: "quick-duel", characters: [fast[s], mid[s]] });
    if (key === "A-focus") { const orig = g.startTurn.bind(g); g.startTurn = (p) => { const before = p.focus; orig(p); if (p.focus > before) tempoN++; }; }
    const r = g.run({ policy: policyFor("certified"), maxSteps: 60000 });
    for (const e of r.events ?? g.events ?? []) { const t = e.breakdown?.attackParts?.find((x) => x.label === "Tempo")?.value; if (t) { tempoSum += t; if (key !== "A-focus") tempoN++; } }
    winners.push(r.winner);
  }
  console.log(printing, key, winners.join(""), "tempo total", tempoSum, key === "A-focus" ? "focus gains" : "spends", tempoN);
}
