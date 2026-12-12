// Equivalence digests: Job Board dispatch (due to be deleted; digested so its removal is a known change). Each of a
// day's contracts is sent a crew and played out with the computer on both seats, as app/today/job-dispatch-panel.tsx's
// sendCrew does (Master for the crew, the contract's difficulty for the opponents), then paid (applyJobBoard).
import "./base-roster-pin.mjs"; // first: pins the roster before any app module copies it
import { boardFor } from "../../app/today/job-board.ts";
import { planDispatch, teamFor } from "../../app/today/job-dispatch.ts";
import { withEdition } from "../../app/play/editions.ts";
import { EngineSession } from "../../app/mat/engine-session.ts";
import { difficultyPolicy } from "../../engine/bots/difficulty.mjs";
import { AT, DAY, TABLE_SETTINGS, digestRunner, economy, freshCareer, receiptDigest, sessionDigest } from "./harness.mjs";

// The panel's matchTable("dispatch", ...) on a device with no Forge Five and no upgrades: the Second Printing table.
// (app/result/match-edition.ts imports without extensions, so Node cannot load it.)
const TABLE = withEdition(TABLE_SETTINGS, "second-printing");
const CREWS = [["DDB-CHR-CORE-020"], ["DDB-CHR-CORE-020", "DDB-CHR-CORE-021"], ["DDB-CHR-CORE-020", "DDB-CHR-CORE-021", "DDB-CHR-CORE-022"]];
const TIES = [{ a: "DDB-CHR-CORE-020", b: "DDB-CHR-CORE-021", type: "ally" }];

/** The crew's seat follows `mine`; the opponents follow `theirs` (the panel's own seat split). */
function seatPolicy(mine, theirs) {
  const seatOf = (game) => (game.pendingChoice ? game.pendingChoice.playerId : game.activePlayer);
  return {
    chooseAction: (game, legal) => (seatOf(game) === 0 ? mine : theirs).chooseAction(game, legal),
    chooseChoice: (game, pending) => (pending.playerId === 0 ? mine : theirs).chooseChoice(game, pending),
  };
}

function dispatch(contract, index) {
  const crew = CREWS[index % CREWS.length];
  const plan = planDispatch(DAY, contract, crew, TIES.filter((tie) => teamFor(contract, crew).includes(tie.a)));
  const policy = seatPolicy(difficultyPolicy("master"), difficultyPolicy(plan.setup.difficulty));
  const session = new EngineSession({ ...plan.setup, humanSeats: [], rulesVersion: "job-dispatch", table: TABLE }, policy);
  for (let guard = 0; guard < 3000 && session.game.winner === null; guard += 1) session.stepBots(200);
  const won = session.game.winner === 0;
  const filing = { day: DAY, contractId: contract.id, tier: contract.tier, dispatched: true, at: AT };
  const { payroll } = won ? economy.applyJobBoard(freshCareer(index + 1), filing) : { payroll: null };
  return { contractId: contract.id, crew, team: plan.team, opponents: plan.opponents, synergy: plan.synergy, won, ...sessionDigest(session), ...receiptDigest(filing, payroll) };
}

const contracts = boardFor(DAY);
digestRunner("job-board-dispatch", `every contract on ${DAY}'s board dispatched and paid when won`, Object.fromEntries(contracts.map((contract, index) => [contract.id, () => dispatch(contract, index)])));
