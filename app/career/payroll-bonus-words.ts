// The names of a won match's payroll lines: the win itself and the earn rules' match bonuses (content/packs.json
// earnRules.bonuses, by their `when` vocabulary). Shared by the result's payroll slip (app/career/career-payroll.tsx) and
// the pay a setup forecasts (app/result/win-pay.ts), so a line is called the same before the fight and after it.
import { economy, type PayrollLine } from "./career.ts";

/** The win's own line (id "win"). */
export const MATCH_WON = "Match won";

const BONUS_LABELS: Record<string, (times: number) => string> = {
  "first-win-local-day": () => "First win of the day",
  "every-third-consecutive-win": () => "Three wins in a row",
  "each-in-match-belt-promotion": (times) => `Belt promotions ×${times}`,
  "win-against-master-difficulty": () => "Beat a Master opponent",
};

/** A bonus line's name ("First win of the day"), or null for a line that is no match bonus. */
export function bonusLabel(line: Pick<PayrollLine, "id" | "times">): string | null {
  const when = economy.packs.earnRules.bonuses.find((bonus) => bonus.id === line.id)?.when ?? "";
  return BONUS_LABELS[when]?.(line.times ?? 1) ?? null;
}
