// One seeded Temp contract played to its end on the real engine session the mat uses (app/mat/engine-session.ts): both
// decks drafted by engine/ladder/temp-contract.mjs through the contract store, the player's picks made by a seeded
// stand-in (half the time the dearest card, else one at random), and every bout fought by `player`, a seat controller:
// the Certified computer for the pay measure (scripts/measure/temp-contract-measure.mjs), Auto for the Auto floor
// (scripts/today/auto-mode-floor-bout.mjs). Base fighters: no card pool, no career.
import { computerController } from "../../engine/seat-control.mjs";
import { stepRng } from "../../engine/run/seeds.mjs";

const { EngineSession } = await import("../../app/mat/engine-session.ts");
const { playOut } = await import("../../app/mat/play-out.ts");
const store = await import("../../app/ladder/hiring/temp-contract-store.ts");
EngineSession.cardPoolSource = () => null;
EngineSession.careerSource = () => false;

export const tempStore = store;
const data = store.tempData();
const byId = new Map(data.cards.map((card) => [card.catalogId, card]));
const dearest = (offer) => offer.reduce((best, id) => ((byId.get(id)?.fpCost ?? 0) > (byId.get(best)?.fpCost ?? 0) ? id : best), offer[0]);

/** Contract `index` under `baseSeed`, played by `player` to its end: the contract, its bouts as { won } in order. */
export function playTempContract(index, { baseSeed = 1, player }) {
  const seed = stepRng(baseSeed, index, 0x51).next() * 2 ** 31 >>> 0 || 1;
  const fighters = store.contractFighters(data.cards);
  let contract = store.newTempContract(data, { id: `sim-${index}`, fighterId: fighters[index % fighters.length], seed });
  const judgement = stepRng(seed, 0, 0x52);
  while (store.contractStatus(contract) === "drafting") {
    const offer = contract.draft.offer;
    contract = store.draftPick(contract, data, judgement.next() < 0.5 ? dearest(offer) : offer[Math.floor(judgement.next() * offer.length)]);
  }
  while (store.contractStatus(contract) === "fighting") {
    const launch = store.boutLaunch(contract);
    const session = playOut({ mode: launch.mode, seed: launch.seed, fighters: [launch.fighterId, launch.opponentId], humanSeats: [], controllers: [player, computerController({ level: launch.difficulty })], rulesVersion: "temp-contract-measure", table: launch.table, difficulty: launch.difficulty, position: launch.position, event: launch.event }, { limit: 3000 });
    contract = store.fileTempBout(contract, { at: contract.bouts.length, won: session.game.winner === 0, opponentId: launch.opponentId });
  }
  return contract;
}

/** Whether a played contract was cleared: all its hires made. */
export const contractCleared = (contract, hires = 3) => store.hiresOf(contract) >= hires;
