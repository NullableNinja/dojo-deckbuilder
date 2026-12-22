// Filing a Quarterly Review attempt's week: its damage (the week's best when it beats it), the milestones that damage
// reaches (paid once a week through the one reward door, careerStore.recordWeeklyBoss) and the coached attempt it
// closes. A bout played on the mat is filed the moment it ends (app/result/match-kind-filers.ts KIND_FILERS.weekly), so
// one Auto finished in the floating pop-up and closed with Done is filed too; the result screen (QuarterlyVerdict) then
// shows that filing and files nothing more. The review panel's own coached attempts file through the same call.
// Framework-free.
import { careerStore, type Payroll } from "../career/career.ts";
import { levelMeritOf } from "../result/payroll-reveal.ts";
import type { FinishedEvent } from "../result/match-kind-filers.ts";
import { closeCoachedAttempt, fileDamage, type ReviewReportSave } from "./quarterly-review.ts";

/** What filing an attempt's week did: a new best or not, the best before and after, and the milestone payroll. */
export type WeeklyFiled = { improved: boolean; previous: number; best: number; payroll: Payroll | null };
export type WeeklyAttempt = { week: string; damage: number; fighterId: string; resultId: string; bossRevision?: number | null };

// Filed once per result, even when a result screen renders more than once (the finish-time filing is also kept in
// storage with the match: app/result/match-filing.ts).
const filedResults = new Map<string, WeeklyFiled>();

/** File one attempt's week, once per result id. `bossRevision`: the Boss rules it was dealt, which choose the milestones. */
export function fileWeeklyResult({ week, damage, fighterId, resultId, bossRevision }: WeeklyAttempt): WeeklyFiled {
  const known = filedResults.get(resultId);
  if (known) return known;
  const { record, improved, previous } = fileDamage(week, damage, fighterId);
  const payroll = careerStore.get().status === "career" ? careerStore.recordWeeklyBoss({ week, damage, bossRevision }) : null;
  const filed = { improved, previous, best: record.best, payroll };
  filedResults.set(resultId, filed);
  return filed;
}

/** An attempt's report as the review keeps it under the panel: the score and what the match and the week paid. */
export function savedReport(id: string, damage: number, rounds: number, match: Payroll | null, milestones: Payroll | null): ReviewReportSave {
  const compact = (pay: Payroll | null) => pay?.eligible ? { merit: pay.merit, counted: levelMeritOf(pay), tickets: pay.tickets, stubs: pay.stubs } : null;
  return { id, damage, rounds, match: compact(match), milestones: compact(milestones) };
}

/**
 * A Quarterly Review bout finished on the mat: its week is filed, and the coached attempt it was taken over from (if any)
 * is closed with its report. Run once by the finish-time filing; returns the week's filing, kept with the match.
 */
export function fileWeeklyBout(event: FinishedEvent): WeeklyFiled | null {
  if (!event.id) return null;
  const damage = event.damageDealt ?? 0;
  const filed = fileWeeklyResult({ week: event.id, damage, fighterId: event.fighterId, resultId: event.resultId ?? event.id, bossRevision: event.bossRevision });
  if (event.attemptId && !careerStore.get().unsaved) closeCoachedAttempt(event.id, event.attemptId, savedReport(event.attemptId, damage, event.record?.rounds ?? 0, event.payroll ?? null, filed.payroll));
  return filed;
}

const isWeeklyFiled = (value: unknown): value is WeeklyFiled =>
  Boolean(value) && typeof (value as WeeklyFiled).best === "number" && typeof (value as WeeklyFiled).improved === "boolean";

/**
 * What the result screen shows for an attempt: the week's filing kept with the finished match, or (a match filed
 * before the week was filed at the finish) the week filed now, once.
 */
export function weeklyFiling(filed: { event?: unknown } | null | undefined, attempt: WeeklyAttempt): WeeklyFiled {
  return isWeeklyFiled(filed?.event) ? filed.event : fileWeeklyResult(attempt);
}
