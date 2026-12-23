// A finished Corporate Ladder run's commendation, as careerStore.recordFieldTestRun files it (content/packs.json
// earnRules.fieldTestRun): the floors cleared, the pass and first pass, and how the run's bouts were played. Every bout
// counts by how it was played, a grudge match included (the lead, Ladder rules audit #10): fought on the mat by hand, it
// is fought; played on Auto, it is auto (watched or not). A watched reel counts by who played it: a one-tap reel as
// ladder-watched, one Standing Orders played as auto-continue-watched, so a one-tap reel is never counted as the
// chain's because the run also used orders. Pure, so tests read it without the run view.
import { floorsCleared, type FieldBest, type FieldRun } from "./ladder-run.ts";

type Bout = FieldRun["bouts"][number];

/** The commendation's filing for a finished run: what useCommendation hands the reward door. */
export function commendationFiling(run: FieldRun, best: FieldBest) {
  const passed = run.status === "won";
  const share = (count: (bout: Bout) => boolean) => (run.bouts.length ? run.bouts.filter(count).length / run.bouts.length : 0);
  // The stops Standing Orders fought: its log has a fight line for each.
  const chainStops = new Set((run.orderLog ?? []).filter((entry) => entry.kind === "fight").map((entry) => entry.stop));
  const watchedBy = (chain: boolean) => (bout: Bout) => Boolean(bout.auto && bout.watched) && chainStops.has(bout.stop) === chain;
  const pace = (bouts: Bout[]) => (bouts.length ? bouts.reduce((sum, bout) => sum + (bout.pace ?? 1), 0) / bouts.length : 1);
  return {
    runId: run.id,
    floorsCleared: floorsCleared(run),
    passed,
    firstPassWithFighter: passed && best.byFighter[run.fighterId]?.passed === 1,
    foughtShare: share((bout) => !bout.auto),
    // Each watched group's share of the bouts, and its reels' share of their 1x length on average.
    watchedShare: share(watchedBy(false)),
    watchedPace: pace(run.bouts.filter(watchedBy(false))),
    chainWatchedShare: share(watchedBy(true)),
    chainWatchedPace: pace(run.bouts.filter(watchedBy(true))),
    timesheetSource: run.orders ? "auto-continue" as const : "ladder-auto" as const,
  };
}
