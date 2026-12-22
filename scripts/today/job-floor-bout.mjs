// One Job Board contract bout for the Auto floor (scripts/today/job-floor.mjs), played headless on the real engine as
// the board would deal it: your seat on the mat's own Auto at Balanced, the opponent at the tier's difficulty.
import { EngineSession } from "../../app/mat/engine-session.ts";
import { playOut } from "../../app/mat/play-out.ts";
import { AUTO_STYLES } from "../../app/mat/auto-styles.ts";
import { withEdition } from "../../app/play/editions.ts";
import { editionFor } from "../../app/play/edition-policy.ts";
import { contractById } from "../../app/today/job-board.ts";
import { contractSetup } from "../../app/today/job-bout.ts";
import { controllerPolicies } from "../../engine/seat-control.mjs";
import { difficultyPolicy } from "../../engine/bots/difficulty.mjs";
import { seatedPolicy } from "../../engine/bout/policy.mjs";

// Base fighters: no card pool, no career (no upgrades, no Forge Five).
EngineSession.cardPoolSource = () => null;
EngineSession.careerSource = () => false;
const AUTO = controllerPolicies({ computer: null, styles: AUTO_STYLES })({ kind: "auto", style: "balanced" });

/** The board's table (app/today/job-board-page.tsx: tempo, no Locations, a balanced Market) with the contract's house rules. */
const boardTable = (houseRules) => withEdition({ tempo: true, locations: false, balancedMarket: true, houseRules, cardPool: null }, editionFor("contract"));

/** Plays one contract by one fighter on one day; `contract` overrides the board's own (a retune being tried). */
export function playContractBout({ contractId, fighterId, day }, contract = contractById(contractId)) {
  const setup = contractSetup(day, contract, fighterId, 0);
  const session = playOut({ mode: "quick-duel", seed: setup.seed, fighters: [setup.fighterId, setup.opponentId], humanSeats: [], rulesVersion: "job-floor", table: boardTable(setup.houseRules ?? []), difficulty: setup.difficulty, position: setup.position, career: false },
    { computer: seatedPolicy((seat) => (seat === 0 ? AUTO : difficultyPolicy(setup.difficulty))), limit: 6000 });
  return { contractId, fighterId, day, won: session.game.winner === 0 };
}
