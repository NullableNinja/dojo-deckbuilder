// One offline sparring report, played (docs/proposals/progression-plan.md §3.2): a seeded Quick Duel with the drilled
// fighter in the player's Auto style against a sparring partner, both judging at the away difficulty (Certified): the
// style's habits (what it buys, when it blocks) on an even footing. Not the mat's Master-judged Auto, which looks ahead
// and costs several times more to play: 24 reports must be ready in seconds on a phone, not a minute. The same report always
// plays the same bout: its seed, fighters, style and printing are fixed on the sheet (engine/economy/away.mjs), and nothing
// here reads the clock, the career or browser storage. The one bout worker (app/mat/bout.worker.ts) plays a sheet off the main
// thread; "Watch it back" plays one report again to get its decisions for the bout reel; Node tests call it directly.
import type { BotPolicy, SavedSession, SessionSetup } from "../mat/engine-session.ts";
import { playOut } from "../mat/play-out.ts";
import { withEdition } from "../play/editions.ts";
import { autoStyleById } from "../mat/auto-styles.ts";
import { policyFor, seatedPolicy } from "../../engine/bout/policy.mjs";

/** One report to play: the sheet's fighter, style and printing, and this report's number, seed and partner. */
export type ReportSpec = { n: number; seed: number; fighterId: string; opponentId: string; style: string; edition: string; difficulty: string };
/** What the sheet shows of a report: the result, HP left, its biggest hit and how it went. */
export type ReportFacts = {
  n: number; opponentId: string; won: boolean; rounds: number;
  hp: number; maxHp: number; foeHp: number; foeMaxHp: number;
  /** The drilled fighter's hardest strike: its damage and the card. */
  bigHit: { damage: number; card: string } | null;
  promotions: number; reversals: number;
};
type PlayedReport = { facts: ReportFacts; saved: SavedSession };

type GameView = { winner: number | null; round: number; players: { hp: number; maxHp: number }[]; events: { type: string; attacker?: number; player?: number; damage?: number; card?: string; reversal?: unknown }[] };

/**
 * The bout a report plays: a career-free Quick Duel on the full catalog (no collection, Forge Five or upgrades), in the
 * Second Printing whatever printing an older sheet names (the First Printing is retired, cut-over M12).
 */
export function sparringSetup(spec: ReportSpec): SessionSetup {
  const table = { ...withEdition({ tempo: true, locations: true, balancedMarket: true, houseRules: [] as string[] }, "second-printing"), cardPool: null };
  return { mode: "quick-duel", seed: spec.seed, fighters: [spec.fighterId, spec.opponentId], humanSeats: [], rulesVersion: "sparring", difficulty: spec.difficulty, table, career: false };
}

/**
 * Seat 0 plays the drilled fighter's style at the away difficulty; seat 1 is the sparring partner at that difficulty.
 * Handed in as the session's computer policy (not `setup.controllers`), so a report's stored save stays format 1.
 */
function sparringPolicy(spec: Pick<ReportSpec, "style" | "difficulty">): BotPolicy {
  const seats = [policyFor({ level: spec.difficulty, habits: autoStyleById(spec.style).habits, peeksAtHand: false }), policyFor({ level: spec.difficulty })];
  return seatedPolicy((seat: number) => seats[seat === 0 ? 0 : 1]) as BotPolicy;
}

/** Play a report to its end on Auto. Throws only on an engine fault (the caller skips that report). */
export function playReport(spec: ReportSpec): PlayedReport {
  const session = playOut(sparringSetup(spec), { computer: sparringPolicy(spec) });
  return { facts: reportFacts(spec, session.game as unknown as GameView), saved: session.save() };
}

/** The facts of a finished report, read from the engine's own event log. */
export function reportFacts(spec: Pick<ReportSpec, "n" | "opponentId">, game: GameView): ReportFacts {
  const mine = game.events.filter((event) => event.type === "attack" && Number(event.attacker) === 0);
  const hardest = mine.reduce<GameView["events"][number] | null>((best, event) => (Number(event.damage) || 0) > (Number(best?.damage) || 0) ? event : best, null);
  const [me, foe] = game.players;
  return {
    n: spec.n, opponentId: spec.opponentId, won: game.winner === 0, rounds: game.round,
    hp: Math.max(0, me.hp), maxHp: me.maxHp, foeHp: Math.max(0, foe.hp), foeMaxHp: foe.maxHp,
    bigHit: hardest && Number(hardest.damage) > 0 ? { damage: Number(hardest.damage), card: String(hardest.card ?? "") } : null,
    promotions: game.events.filter((event) => event.type === "promotion" && Number(event.player) === 0).length,
    reversals: mine.filter((event) => Boolean(event.reversal)).length,
  };
}
