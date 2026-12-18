import { printingTable, policyFor, play } from "./common.mjs";
for (const printing of ["first", "second"]) {
  const { data, GameClass } = await printingTable(printing);
  const fighters = data.cards.filter((c) => c.cardType === "Character");
  const t = Date.now(); let tempo = 0, errs = 0;
  for (let seed = 1; seed <= 20; seed++) { const r = play(GameClass, data, { seed, mode: "quick-duel", characters: [fighters[seed % 41], fighters[(seed * 7 + 3) % 41]] }, policyFor()); if (!r) errs++; else tempo += r.tempo.spends; }
  console.log(printing, fighters.length, "ms/game", (Date.now() - t) / 20, "tempo spends/game", tempo / 20, "errors", errs);
}
