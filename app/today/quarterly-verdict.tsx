// The Quarterly Review's filing and its verdict on the mat: a finished attempt's damage filed once (the week's best and
// its milestones, paid once a week), the line naming the next milestone, and QuarterlyVerdict, the result page's panel
// for a review taken over and finished by hand. Kept apart from the review page (quarterly-review-panel.tsx) because the
// mat's result imports it: the mat loads this and its one rule, never the review page, its coaching fan or its styles.
import { useEffect } from "react";
import { careerStore, type Payroll } from "../career/career";
import { PayrollReceipt } from "../career/career-payroll";
import { levelMeritOf } from "../result/payroll-reveal";
import { FoldPay, LeadOn } from "../result/result-primary";
import { navigate } from "../shell/routing";
import { VerdictPanel } from "../ui/verdict-panel";
import { closeCoachedAttempt, fileDamage, REVIEW, rewardLabel, reviewMilestones, type ReviewReportSave } from "./quarterly-review";
import "./quarterly-verdict.css";

export type Milestone = ReturnType<typeof reviewMilestones>[number];
const paidMilestone = (week: string, damage: number) => Boolean(careerStore.get().state?.receipts.some((entry) => entry.matchId === `weekly:${week}:${damage}`));
/** Whether the week has reached `damage`: the best score passed it, or its milestone was paid. */
export const reached = (week: string, best: number, damage: number) => best >= damage || paidMilestone(week, damage);
/** The next milestone in `milestones`: the table of the Boss rules the attempt is dealt on (reviewMilestones). */
export const nextMilestone = (week: string, best: number, milestones: readonly Milestone[]) => milestones.find((milestone) => !reached(week, best, milestone.damage));

export function RewardGap({ week, best, paid, milestones }: { week: string; best: number; paid: boolean; milestones: readonly Milestone[] }) {
  const next = nextMilestone(week, best, milestones);
  return <p className="qr-reward-gap">{!paid && "No milestone reached this time. "}{next ? `Next milestone: ${next.damage - best} more damage for ${rewardLabel(next)}.` : "All weekly milestones reached."}</p>;
}

/** A finished attempt as the review's record keeps it. */
export function savedReport(id: string, damage: number, rounds: number, match: Payroll | null, milestones: Payroll | null): ReviewReportSave {
  const compact = (pay: Payroll | null) => pay?.eligible ? { merit: pay.merit, counted: levelMeritOf(pay), tickets: pay.tickets, stubs: pay.stubs } : null;
  return { id, damage, rounds, match: compact(match), milestones: compact(milestones) };
}

/** Under a finished attempt's result: the damage, the week's best, and any milestones it reached (paid once). */
export type Filed = { improved: boolean; previous: number; best: number; payroll: Payroll | null };
// Filed once per result, even when the result screen renders more than once.
const filedResults = new Map<string, Filed>();
/** `bossRevision`: the Boss rules the attempt was dealt on, which choose the week's milestone table. */
export function fileResult(week: string, damage: number, fighterId: string, resultId: string, bossRevision?: number | null): Filed {
  const known = filedResults.get(resultId);
  if (known) return known;
  const { record, improved, previous } = fileDamage(week, damage, fighterId);
  const payroll = careerStore.get().status === "career" ? careerStore.recordWeeklyBoss({ week, damage, bossRevision }) : null;
  const filed = { improved, previous, best: record.best, payroll };
  filedResults.set(resultId, filed);
  return filed;
}

export function QuarterlyVerdict({ week, damage, fighterId, resultId, attemptId, rounds, matchPayroll, bossRevision }: { week: string; damage: number; fighterId: string; resultId: string; attemptId?: string; rounds: number; matchPayroll: Payroll | null; bossRevision?: number | null }) {
  const { improved, previous, best, payroll } = fileResult(week, damage, fighterId, resultId, bossRevision);
  useEffect(() => {
    if (attemptId && !careerStore.get().unsaved) closeCoachedAttempt(week, attemptId, savedReport(attemptId, damage, rounds, matchPayroll, payroll));
  }, [week, attemptId, damage, rounds, matchPayroll, payroll]);
  return <VerdictPanel label={REVIEW.title} eyebrow={REVIEW.title} onward={<LeadOn label="Back to the review" onPress={() => navigate({ page: "review" })} />}>
    <p><b>{damage} damage</b> to the {REVIEW.bossTitle}. {improved ? (previous ? `A new best this week (up from ${previous}).` : "Your first score this week.") : `Your best this week is still ${best}.`}</p>
    <RewardGap week={week} best={best} paid={Boolean(payroll?.eligible)} milestones={reviewMilestones(bossRevision ?? null)} />
    <FoldPay id="quarterly-milestone" label="Quarterly Review milestone" payroll={payroll}>{payroll?.eligible ? <PayrollReceipt payroll={payroll} startDelay={200} /> : null}</FoldPay>
  </VerdictPanel>;
}
