// The pre-run warning for a Boss Blitz team that folds under pressure: one plain line when the three fighters' printed
// DEF adds up to content/bosses/v3/roster.json pressureWarning.teamDefenseAtMost or less (measured: such teams clear a
// V3 ladder about 17% of the time). It reads stats, never who the fighters are, and says nothing while V3 is off.
// app/play/boss-run-brief.tsx TeamPressureNote shows it.
import roster from "../../content/bosses/v3/roster.json" with { type: "json" };
import { V3_LIVE } from "./boss-rules-switch.ts";

type PressureWarning = { teamDefenseAtMost: number; line: string };
type StatsHolder = { stats?: Record<string, unknown> | null } | undefined;

const WARNING = (roster as { pressureWarning: PressureWarning }).pressureWarning;

const defenseOf = (fighter: StatsHolder) => Number(fighter?.stats?.DEF);

/** The warning line for a full team of three, or null when the team holds up (or V3 is off, or a DEF is unknown). */
export function teamPressureLine(fighters: StatsHolder[], live = V3_LIVE): string | null {
  if (!live || fighters.length !== 3) return null;
  const defenses = fighters.map(defenseOf);
  if (defenses.some((value) => !Number.isFinite(value))) return null;
  return defenses.reduce((sum, value) => sum + value, 0) <= WARNING.teamDefenseAtMost ? WARNING.line : null;
}
