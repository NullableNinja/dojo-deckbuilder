// "While you were out" in words (docs/proposals/progression-plan.md §3.2): many sparring reports summed up as one
// readable sheet. A headline, the totals, the two or three best moments (each from a different report) and the full
// list, one line per report. Pure and framework-free: the sheet, the slip and tests all read it.
import type { ReportFacts } from "./away-sim.ts";

export type Moment = { n: number; kind: "comeback" | "flawless" | "big-hit" | "quick-win" | "promotion"; score: number; text: string };
type SheetSummary = {
  headline: string; played: number; wins: number; losses: number; merit: number;
  moments: Moment[];
  lines: { n: number; won: boolean; text: string; merit: number }[];
};

type Names = { fighter: (id: string) => string; card: (id: string) => string };

/** The best thing that happened in one report, with a score to rank it against the others (null for a plain bout). */
export function bestMoment(report: ReportFacts, names: Names): Moment | null {
  const foe = names.fighter(report.opponentId);
  const candidates: Moment[] = [];
  const left = report.maxHp > 0 ? report.hp / report.maxHp : 0;
  if (report.won && report.hp > 0 && left <= 0.25) candidates.push({ n: report.n, kind: "comeback", score: 4 + (1 - left), text: `A comeback against ${foe}, won with ${report.hp} HP left.` });
  if (report.won && report.hp >= report.maxHp) candidates.push({ n: report.n, kind: "flawless", score: 4, text: `Beat ${foe} without taking a point of damage.` });
  if (report.bigHit && report.bigHit.damage >= 5) candidates.push({ n: report.n, kind: "big-hit", score: report.bigHit.damage / 2, text: `${names.card(report.bigHit.card)} landed for ${report.bigHit.damage} against ${foe}.` });
  if (report.won && report.rounds > 0 && report.rounds <= 5) candidates.push({ n: report.n, kind: "quick-win", score: 3 + (6 - report.rounds) / 2, text: `Put ${foe} away in ${report.rounds} round${report.rounds === 1 ? "" : "s"}.` });
  if (report.promotions >= 4) candidates.push({ n: report.n, kind: "promotion", score: 2 + report.promotions / 4, text: `Climbed ${report.promotions} Belts against ${foe}.` });
  return candidates.sort((left, right) => right.score - left.score)[0] ?? null;
}

/** The sheet for `reports` (in any order) and what each was paid (by report number). */
export function summariseSheet({ fighterName, reports, merit, paid, names, most = 3 }: { fighterName: string; reports: ReportFacts[]; merit: number; paid: Record<number, number>; names: Names; most?: number }): SheetSummary {
  const ordered = [...reports].sort((left, right) => left.n - right.n);
  const wins = ordered.filter((report) => report.won).length;
  const losses = ordered.length - wins;
  const moments = ordered.map((report) => bestMoment(report, names)).filter((moment): moment is Moment => moment !== null)
    .sort((left, right) => right.score - left.score || left.n - right.n).slice(0, most);
  const bouts = (count: number) => `${count} bout${count === 1 ? "" : "s"}`;
  const headline = !ordered.length ? `${fighterName} kept the mat warm. No bouts this time.`
    : wins === ordered.length ? `${fighterName} sparred ${bouts(ordered.length)} and won every one.`
    : wins === 0 ? `${fighterName} sparred ${bouts(ordered.length)} and learned the hard way: no wins this time.`
    : `${fighterName} sparred ${bouts(ordered.length)}: ${wins} won, ${losses} lost.`;
  const lines = ordered.map((report) => ({
    n: report.n, won: report.won, merit: paid[report.n] ?? 0,
    text: `${report.won ? "Beat" : "Lost to"} ${names.fighter(report.opponentId)} in ${report.rounds} round${report.rounds === 1 ? "" : "s"}, ${report.hp}/${report.maxHp} HP left`,
  }));
  return { headline, played: ordered.length, wins, losses, merit, moments, lines };
}
