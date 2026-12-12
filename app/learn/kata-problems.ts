// Kata Problems: puzzles on the real engine. Each starts mid-fight (engine/positions.mjs) at the start of your
// Yell, and asks for a knockout before your Yell ends. Order matters: cards that pay for being first, second,
// or after a Low Attack. The solver walks every line of play in the engine itself, so a puzzle is only filed
// when it has a solution, and its target HP is the most damage the position can deal. Pure and tested.
// Problems come in sets, one per printing (app/learn/kata-catalog.ts): a problem is dealt in the printing its position names.
import { EngineSession, type EngineAction, type SessionSetup } from "../mat/engine-session.ts";
import { withEdition } from "../play/editions.ts";
import type { KataProblem } from "./kata-catalog.ts";

export { KATA_PROBLEMS, KATA_SETS, formOpen, kataProblemById, kataSet, nextOpenProblem, type KataForm, type KataProblem, type KataSet } from "./kata-catalog.ts";

export const KATA_TABLE = { tempo: false, locations: false, balancedMarket: true, houseRules: [] as string[], cardPool: null };

/**
 * A problem is dealt in the printing its position names, stamped on the setup so saves and replays rebuild it. A
 * puzzle is a fixed position: in the Second Printing it is played without Combo learning (no Belt draft, Breakthrough
 * offer or Momentum) and with the canonical starter deck its positions were built and solved with, so the solved lines
 * stay exactly the ones the solver filed.
 */
function problemSetup(problem: KataProblem): SessionSetup {
  const table = withEdition(KATA_TABLE, problem.edition);
  return { mode: "quick-duel", seed: problem.seed, fighters: problem.fighters, humanSeats: [0], rulesVersion: "kata", table: problem.edition === "second-printing" ? { ...table, learnedCombos: "off", starters: "canonical" } : table, difficulty: "certified", position: problem.position, event: { kind: "kata", id: problem.id } };
}

/** The table at the start of your Yell (Initiate has nothing to do in a puzzle, so it is passed for you). */
export function startProblem(problem: KataProblem): EngineSession {
  const session = new EngineSession(problemSetup(problem));
  if (session.game.activePlayer === 0 && session.game.phase === "Initiate") {
    const pass = session.legalFor(0).find((action) => action.type === "pass");
    if (pass) session.act(pass);
  }
  return session;
}

type ProblemStatus = "solving" | "solved" | "failed";

/** Solved on a knockout; failed once your Yell is over without one. */
export function problemStatus(session: EngineSession): ProblemStatus {
  const { game } = session;
  if (game.winner === 0) return "solved";
  if (game.winner !== null) return "failed";
  if (game.pendingChoice) return "solving";
  return game.activePlayer === 0 && game.phase === "Yell" ? "solving" : "failed";
}

type Step = { kind: "action"; action: EngineAction } | { kind: "choice"; optionId: string };
/** A play with the words a line of play names it by ("Attack Basic Jab", "choose High"). */
type LabelledStep = { step: Step; label: string };

/** The plays a puzzle considers: Attacks, Kata and other cards, and answers to your own choices. Never "pass". */
function moves(session: EngineSession): LabelledStep[] {
  const { game } = session;
  const pending = game.pendingChoice;
  if (pending?.playerId === 0) return pending.options.map((option) => ({ step: { kind: "choice", optionId: option.id }, label: `choose ${option.label ?? option.id}` }));
  const nameOf = (cardId: string | undefined) => game.players[0].hand.find((card) => card.instanceId === cardId)?.name ?? "";
  return session.legalFor(0).filter((action) => action.type === "play-attack" || action.type === "play-card").map((action) => ({
    step: { kind: "action", action },
    label: `${action.type === "play-attack" ? "Attack" : "Play"} ${nameOf(action.cardId)}${action.zone ? ` (${action.zone})` : ""}`.trim(),
  }));
}

/**
 * Lets the computer answer until you must act again or nothing is left for it to do. stepBots pauses on every
 * visible beat (a strike), so a Block that opens the defender's Reversal window needs another call to resolve it.
 */
function settle(session: EngineSession) {
  for (let beats = 0; beats < 50; beats += 1) {
    const before = session.decisions.length;
    session.stepBots(200);
    if (session.decisions.length === before) return;
  }
}

type Solution = { wins: number; lines: number; best: number; winning: string[][] };

/**
 * Walks every line of play from the start of the puzzle and counts the ones that end in a knockout. `best` is
 * the most damage any line deals (with the defender's HP lifted out of reach), which is how puzzles are tuned.
 */
export function solveProblem(problem: KataProblem, { measure = false, limit = 20000 } = {}): Solution {
  const target = measure ? { ...problem, position: { ...problem.position, seats: problem.position.seats?.map((seat, index) => index === 1 ? { ...seat, hp: 999, maxHp: 999 } : seat) } } : problem;
  const result: Solution = { wins: 0, lines: 0, best: 0, winning: [] };
  const startHp = (session: EngineSession) => session.game.players[1].hp;
  const root = startProblem(target);
  const opening = startHp(root);
  // Each node replays the whole match so far, the computer's answers included, then lets the computer answer again.
  const walk = (decisions: Step[], names: string[]) => {
    if (result.lines >= limit) return;
    const session = EngineSession.restore({ format: 1, setup: root.setup, decisions });
    if (!session) return;
    settle(session);
    const status = problemStatus(session);
    const options = status === "solving" ? moves(session) : [];
    if (status !== "solving" || options.length === 0) {
      result.lines += 1;
      result.best = Math.max(result.best, opening - Math.max(0, session.game.players[1].hp));
      if (status === "solved") { result.wins += 1; if (result.winning.length < 5) result.winning.push(names); }
      return;
    }
    const base = session.decisions as Step[];
    for (const move of options) walk([...base, move.step], [...names, move.label]);
  };
  walk(root.decisions as Step[], []);
  return result;
}

/**
 * Plays a line of play (the solver's labels) from the start of the puzzle, then ends your Yell, and says how the
 * puzzle stands: solved or failed. A step that is no longer a legal play throws, naming the step, so a card change
 * that breaks a problem's intended line fails loudly instead of quietly changing the puzzle.
 */
export function playLine(problem: KataProblem, line: string[]): ProblemStatus {
  const session = startProblem(problem);
  line.forEach((label, index) => {
    settle(session);
    const move = moves(session).find((candidate) => candidate.label === label);
    if (!move) throw new Error(`${problem.id}: step ${index + 1} "${label}" is not a legal play (offered: ${moves(session).map((candidate) => candidate.label).join("; ") || "nothing"})`);
    const applied = move.step.kind === "choice" ? session.choose(move.step.optionId) : session.act(move.step.action);
    if (!applied) throw new Error(`${problem.id}: step ${index + 1} "${label}" was refused by the engine`);
  });
  settle(session);
  const pass = session.legalFor(0).find((action) => action.type === "pass");
  if (problemStatus(session) === "solving" && pass) { session.act(pass); settle(session); }
  return problemStatus(session);
}

export { readKataProgress, recordAttempt, type KataProgress } from "./kata-progress.ts";
