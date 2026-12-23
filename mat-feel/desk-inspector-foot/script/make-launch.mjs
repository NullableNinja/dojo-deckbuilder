// Builds a launch request that opens #play on a seeded Quick Duel at the player's own Ascend, so the mat opens the
// Upgrade desk on its Market (the Acquisition Desk). Auto plays the seat up to there, then the seat is handed back.
//   node make-launch.mjs <worktree> <out.json>
import { writeFileSync } from "node:fs";
const [WT, out] = process.argv.slice(2);
const { newMatSession } = await import(`${WT}/app/mat/mat-session.ts`);
const controls = await import(`${WT}/app/mat/auto-battle-controls.ts`);
const def = (await import(`${WT}/app/data/game-definition.json`, { with: { type: "json" } })).default;
const start = { mode: "quick-duel", fighterId: "DDB-CHR-CORE-014", opponentId: "DDB-CHR-CORE-031", seed: 11, table: {}, difficulty: "certified" };
const session = newMatSession(start, { rulesVersion: def.rulesRevision, table: {}, difficulty: "certified", player: "" });
controls.handToAuto(session, 0, "balanced");
const atOwnAscend = () => session.game.phase === "Ascend" && session.game.activePlayer === 0 && session.waitingOn() === 0 && session.game.round >= 2;
for (let step = 0; step < 2000 && !session.over && !atOwnAscend(); step += 1) controls.stepPaced(session);
if (!atOwnAscend()) throw new Error("never reached the player's Ascend");
session.setController(0, { kind: "person" });
console.log("round", session.game.round, "focus", session.game.players[0].focus, "market", session.game.market.map((card) => card.name).join(" | "));
writeFileSync(out, JSON.stringify({ ...start, restore: session.save() }));
