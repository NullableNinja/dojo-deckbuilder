// Equivalence digests: whole Ladder runs on auto-continue orders, in every Auto style. Every bout is played on the
// real engine and filed through the real economy (fileChainBout), so the run's Merit is in the digest. Slow tier.
import "./base-roster-pin.mjs"; // first: pins the roster before any app module copies it
import { autoBattle } from "../../app/ladder/ladder-bout.ts";
import { chainStep, chainTally, fileChainBout, startChain } from "../../app/mat/auto-continue.ts";
import { AUTO_CONTINUE, defaultOrders } from "../../app/ladder/ladder-orders.ts";
import { FLOORS, newRun } from "../../app/ladder/ladder-run.ts";
import { AUTO_STYLES } from "../../app/mat/auto-styles.ts";
import { withEdition } from "../../app/play/editions.ts";
import { AT, DAY, SEEDS, TABLE_SETTINGS, digestRunner, freshCareer, payMatch, sessionDigest, stableHash } from "./harness.mjs";

const FIGHTER = "DDB-CHR-CORE-001";
const TABLE = withEdition(TABLE_SETTINGS, "second-printing");

function autoContinueRun(style, seed) {
  let state = freshCareer(seed);
  const bouts = [];
  const filers = {
    // careerStore.fileResult stamps the Timesheet source on the receipt (app/career/career.ts).
    fileResult: (given, source, { unpaid }) => { const receipt = { ...given, timesheet: { source, ...(unpaid ? { unpaid: true } : {}) } }; const paid = payMatch(state, receipt); state = paid.state; return paid.payroll; },
    recordPersonnel: () => {},
  };
  const fight = (run, { style: boutStyle, unpaid }) => {
    const bout = autoBattle(run, { table: TABLE, style: boutStyle, names: String });
    const merit = fileChainBout(bout, unpaid, filers, AT);
    bouts.push({ ...sessionDigest(bout.session), merit });
    return { won: bout.won, hpAfter: bout.hpAfter, opponentId: bout.setup.opponentId, text: "bout", merit, unpaid };
  };
  // The run's big moments (a floor boss, a rare find) hand back by default; these whole runs keep them off, as before.
  const orders = defaultOrders(style);
  for (const row of AUTO_CONTINUE.stops) if (row.bigMoment) orders.stops[row.id] = false;
  let run = startChain(newRun(FIGHTER, seed, `${DAY}T08:00:00Z`), orders);
  let reason = null;
  // Carry on after a Spare Uniform, as pressing Auto-continue again does.
  for (let step = 0; step < 400 && (!reason || reason === "spare-used"); step += 1) {
    ({ run, stop: reason } = chainStep(run, { handFloor: FLOORS.length, unpaid: false, ack: null }, { timesheetFull: () => false, fight }));
  }
  return {
    stopReason: reason, status: run.status, stop: run.stop, hp: run.hp, tally: chainTally(run),
    boutHash: stableHash(bouts), orderLogHash: stableHash(run.orderLog), merit: state.merit, receiptsHash: stableHash(state.receipts),
  };
}

const cases = {};
for (const { id } of AUTO_STYLES.styles) for (const seed of SEEDS.slice(0, 2)) cases[`${id}/seed-${seed}`] = () => autoContinueRun(id, seed);
digestRunner("ladder-auto-styles", "whole runs on auto-continue orders in every Auto style, bouts filed for Merit", cases);
