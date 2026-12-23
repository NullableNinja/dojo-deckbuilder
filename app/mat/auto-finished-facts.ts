// Format the result only on a battle surface that displays it.
import type { SavedSession } from "./engine-session.ts";
import { payrollSplitWords } from "../result/merit-split.ts";
import { formatAmount } from "../ui/amount.ts";

export type FinishedFacts = { won: boolean; round: number; hp: number; maxHp: number; merit: number | null; split: string | null };

type PayrollLike = { lines?: { id: string; turns?: number; autoTurns?: number; rate?: number }[]; merit?: number; eligible?: boolean } | null | undefined;
type FinishedTable = { winner: number | null; round: number; players: readonly { hp: number; maxHp: number }[] };

/** What the card says about a finished bout: the result, the round, your HP left, what it paid and the Merit split. */
export function finishedFacts(game: FinishedTable, seat: number, payroll?: PayrollLike): FinishedFacts {
  const me = game.players[seat];
  const merit = payroll && payroll.eligible !== false && typeof payroll.merit === "number" ? payroll.merit : null;
  return {
    won: game.winner === seat,
    round: game.round,
    hp: Math.max(0, me?.hp ?? 0),
    maxHp: me?.maxHp ?? 0,
    merit,
    split: payrollSplitWords(payroll?.lines),
  };
}

export const finishedSummary = (facts: FinishedFacts) => `${facts.won ? "Won" : "Lost"} in round ${facts.round}, ${facts.hp} of ${facts.maxHp} HP left${facts.merit !== null ? `, ${formatAmount(facts.merit)} Merit` : ""}.`;

/** Whether a finished match can be watched back as a bout reel (one on one; a crowd has no reel). */
export const reelable = (saved: Pick<SavedSession, "setup">) => saved.setup.fighters.length === 2 && !saved.setup.rosters;
