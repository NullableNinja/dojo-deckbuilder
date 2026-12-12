// Equivalence digests: the career reducer (engine/economy/collection.mjs through app/career/career.ts's economy). A seeded script of
// filings — matches, a Ladder run, a Quarterly Review, a contract, a punch card, a sparring sheet, event rewards and
// boosters — applied to a fresh career in order; every payroll and the final state are digested, and the state's
// Dojo Record code round-trips.
import "./base-roster-pin.mjs"; // first: pins the roster before any app module copies it
import { exportCode, parseCode } from "../../app/career/career.ts";
import { Rng } from "../../engine/rng.mjs";
import { AT, DAY, SEEDS, digestRunner, economy, freshCareer, stableHash } from "./harness.mjs";

const DIFFICULTIES = ["student", "certified", "master"];

/** The filings a seed makes, in order: each is [label, (state, index) => { state, payroll? }]. */
function filingsFor(seed) {
  const rng = new Rng(seed);
  const roll = (count) => Math.floor(rng.next() * count);
  const filings = [];
  for (let index = 0; index < 8; index += 1) {
    const receipt = { matchId: `equivalence-${seed}-${index}`, mode: "quick-duel", table: "vs-bots", result: roll(3) ? "win" : "loss", rounds: 3 + roll(8), difficulty: DIFFICULTIES[roll(3)], promotions: roll(4), opponents: 1, day: DAY, at: AT };
    filings.push([`match-${index}`, (state) => economy.applyMatchResult(state, receipt)]);
  }
  filings.push(["ladder-run", (state) => economy.applyFieldTestRun(state, { runId: `run-${seed}`, floorsCleared: 1 + roll(6), passed: rng.next() > 0.5, foughtShare: 1, day: DAY, at: AT })]);
  filings.push(["quarterly-review", (state) => economy.applyWeeklyBoss(state, { week: "2026-W50", damage: 20 + roll(200), at: AT })]);
  filings.push(["job-board", (state) => economy.applyJobBoard(state, { day: DAY, contractId: "job-10", tier: "hazardous", at: AT })]);
  filings.push(["punch-card", (state) => economy.applyPunchCard(state, { card: 1, at: AT })]);
  filings.push(["sparring-sheet", (state) => economy.applySparringSheet(state, { sheetId: `sheet-${seed}`, reports: [{ won: true }, { won: rng.next() > 0.5 }], day: DAY, at: AT })]);
  filings.push(["event-rewards", (state) => economy.grantRewards(state, { receiptId: `story:${seed}`, mode: "story-mode", rewards: [{ kind: "foil-sheet", count: 1 }, { kind: "booster-ticket", count: 2 }], at: AT })]);
  filings.push(["boosters", (state) => openEveryTicket(state)]);
  return filings;
}

/** Open a booster of the first unlocked series for every ticket held. */
function openEveryTicket(state) {
  const series = economy.seriesStatus(state).find((entry) => entry.unlocked)?.id;
  const opened = [];
  let current = state;
  for (let guard = 0; guard < 20 && series && (current.wallet["booster-ticket"] ?? 0) > 0; guard += 1) {
    const result = economy.openBooster(current, series, AT);
    if (result.error) break;
    opened.push(result.cards);
    current = result.state;
  }
  return { state: current, payroll: { opened } };
}

async function careerScript(seed) {
  let state = freshCareer(seed);
  const steps = {};
  for (const [label, file] of filingsFor(seed)) {
    const result = file(state);
    state = result.state;
    const payroll = result.payroll ?? {};
    steps[label] = { merit: payroll.merit ?? null, eligible: payroll.eligible ?? null, payrollHash: stableHash(payroll) };
  }
  const code = await exportCode(state);
  const back = await parseCode(code);
  return {
    steps,
    merit: state.merit, meritOnly: state.meritOnly ?? 0, wallet: state.wallet, level: economy.lifetimeMerit ? economy.lifetimeMerit(state) : null,
    stateHash: stableHash(state),
    codeRoundTrip: { codeLength: code.length, backHash: stableHash(back) },
  };
}

digestRunner("career-reducer", "a seeded script of filings applied to a fresh career, and its Dojo Record code", Object.fromEntries(SEEDS.map((seed) => [`seed-${seed}`, () => careerScript(seed)])));
