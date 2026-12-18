import { printingTable, withStats, variantClass } from "./common.mjs";
for (const printing of ["first", "second"]) {
  const { data, GameClass } = await printingTable(printing);
  const f = data.cards.filter((c) => c.cardType === "Character");
  const g = new GameClass(data, { seed: 3, mode: "quick-duel", characters: [withStats(f[3], { Speed: 2, ATK: 1 }), f[5]] });
  const H = variantClass(GameClass, 0, "hp"); const h = new H(data, { seed: 3, mode: "quick-duel", characters: [f[3], f[5]] });
  console.log(printing, f[3].stats, "->", g.players[0].speed, g.players[0].atk, "cur", g.currentSpeed(g.players[0]), "hp", g.players[0].hp, "hpVariant", h.players[0].hp, h.players[1].hp, "tempo", g.tableOptions.tempo, g.turnOrder);
  const off = new GameClass(data, { seed: 3, mode: "quick-duel", characters: [f[3], f[5]], table: { tempo: false } });
  console.log(" tempo off ->", off.tableOptions.tempo, off.players[0].tempo);
}
