// Kata Problems: puzzles on the real engine. Each starts mid-fight (engine/positions.mjs) at the start of your
// Yell, and asks for a knockout before your Yell ends. Order matters: cards that pay for being first, second,
// or after a Low Attack. The solver walks every line of play in the engine itself, so a puzzle is only filed
// when it has a solution, and its target HP is the most damage the position can deal. Pure and tested.
import problems from "../content/kata-problems.json" with { type: "json" };
import { EngineSession, type EngineAction, type SessionSetup } from "./engine-session.ts";

export type KataProblem = {
  id: string; number: number; title: string; difficulty: 1 | 2 | 3; brief: string; hint: string; lesson: string;
  fighters: [string, string]; seed: number;
  position: NonNullable<SessionSetup["position"]>;
};

export const KATA_PROBLEMS = problems.problems as KataProblem[];
export const KATA_TABLE = { tempo: false, locations: false, balancedMarket: true, houseRules: [] as string[], cardPool: null };

export function problemSetup(problem: KataProblem): SessionSetup {
  return { mode: "quick-duel", seed: problem.seed, fighters: problem.fighters, humanSeats: [0], rulesVersion: "kata", table: KATA_TABLE, difficulty: "certified", position: problem.position, event: { kind: "kata", id: problem.id } };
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

export type ProblemStatus = "solving" | "solved" | "failed";

/** Solved on a knockout; failed once your Yell is over without one. */
export function problemStatus(session: EngineSession): ProblemStatus {
  const { game } = session;
  if (game.winner === 0) return "solved";
  if (game.winner !== null) return "failed";
  if (game.pendingChoice) return "solving";
  return game.activePlayer === 0 && game.phase === "Yell" ? "solving" : "failed";
}

/** The plays a puzzle considers: Attacks, Kata and other cards, and answers to your own choices. Never "pass". */
function moves(session: EngineSession): { kind: "action"; action: EngineAction }[] | { kind: "choice"; optionId: string }[] {
  const { game } = session;
  if (game.pendingChoice?.playerId === 0) return game.pendingChoice.options.map((option) => ({ kind: "choice" as const, optionId: option.id }));
  return session.legalFor(0).filter((action) => action.type === "play-attack" || action.type === "play-card").map((action) => ({ kind: "action" as const, action }));
}

export type Solution = { wins: number; lines: number; best: number; winning: string[][] };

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
  type Step = { kind: "action"; action: EngineAction } | { kind: "choice"; optionId: string };
  // Each node replays the whole match so far, the computer's answers included, then lets the computer answer again.
  const walk = (decisions: Step[], names: string[]) => {
    if (result.lines >= limit) return;
    const session = EngineSession.restore({ format: 1, setup: root.setup, decisions });
    if (!session) return;
    session.stepBots(200);
    const status = problemStatus(session);
    const options = status === "solving" ? moves(session) : [];
    if (status !== "solving" || options.length === 0) {
      result.lines += 1;
      result.best = Math.max(result.best, opening - Math.max(0, session.game.players[1].hp));
      if (status === "solved") { result.wins += 1; if (result.winning.length < 5) result.winning.push(names); }
      return;
    }
    const base = session.decisions as Step[];
    for (const move of options) {
      const label = move.kind === "choice" ? `choose ${move.optionId}` : `${move.action.type === "play-attack" ? "Attack" : "Play"} ${session.game.players[0].hand.find((card) => card.instanceId === move.action.cardId)?.name ?? ""}${move.action.zone ? ` (${move.action.zone})` : ""}`;
      walk([...base, move], [...names, label.trim()]);
    }
  };
  walk(root.decisions as Step[], []);
  return result;
}

// ---------- Progress on this device ----------

const KEY = "paper-fu-kata-v1";
export type KataProgress = Record<string, { solvedAt: string; attempts: number }>;

export function readKataProgress(): KataProgress {
  try { const parsed = JSON.parse(window.localStorage.getItem(KEY) ?? "{}"); return parsed && typeof parsed === "object" ? parsed : {}; } catch { return {}; }
}

export function recordAttempt(id: string, solved: boolean) {
  const progress = readKataProgress();
  const entry = progress[id] ?? { solvedAt: "", attempts: 0 };
  const next = { ...progress, [id]: { attempts: entry.attempts + 1, solvedAt: entry.solvedAt || (solved ? new Date().toISOString() : "") } };
  try { window.localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* storage blocked */ }
  return next;
}
