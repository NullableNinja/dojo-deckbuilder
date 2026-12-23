// A finished Corporate Ladder run's commendation, as careerStore.recordFieldTestRun files it (content/packs.json
// earnRules.fieldTestRun): the floors cleared, the pass and first pass, and how the run's bouts were played. Every bout
// counts by how it was played, a grudge match included (the lead, Ladder rules audit #10): fought on the mat by hand, it
// is fought; played on Auto, it is auto (watched or not). Pure, so tests read it without the run view.
import { floorsCleared, type FieldBest, type FieldRun } from "./ladder-run.ts";

type Bout = FieldRun["bouts"][number];

/** The commendation's filing for a finished run: what useCommendation hands the reward door. */
export function commendationFiling(run: FieldRun, best: FieldBest) {
  const passed = run.status === "won";
  const share = (count: (bout: Bout) => boolean) => (run.bouts.length ? run.bouts.filter(count).length / run.bouts.length : 0);
  const watched = run.bouts.filter((bout) => bout.auto && bout.watched);
  return {
    runId: run.id,
    floorsCleared: floorsCleared(run),
    passed,
    firstPassWithFighter: passed && best.byFighter[run.fighterId]?.passed === 1,
    foughtShare: share((bout) => !bout.auto),
    watchedShare: share((bout) => Boolean(bout.auto && bout.watched)),
    // The watched bouts' share of their reels' 1x length, on average: the commendation counts their part by it.
    watchedPace: watched.length ? watched.reduce((sum, bout) => sum + (bout.pace ?? 1), 0) / watched.length : 1,
    timesheetSource: run.orders ? "auto-continue" as const : "ladder-auto" as const,
  };
}
