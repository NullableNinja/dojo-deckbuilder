// The Quarterly Review's verdict on the mat: the line naming the next milestone, and QuarterlyVerdict, the result page's
// panel for a review taken over and finished by hand. The filing itself (the week's best and its milestones, paid once
// a week) is app/today/quarterly-filing.ts, which the mat runs when the bout ends. Kept apart from the review page (quarterly-review-panel.tsx) because the
// mat's result imports it: the mat loads this and its one rule, never the review page, its coaching fan or its styles.
import { useEffect } from "react";
import { careerStore, type Payroll } from "../career/career";
import { weeklyMilestonesPaid } from "../../engine/economy/wallet.mjs";
import { PayrollReceipt } from "../career/career-payroll";
import { FoldPay, LeadOn } from "../result/result-primary";
import { navigate } from "../shell/routing";
import { VerdictPanel } from "../ui/verdict-panel";
import { closeCoachedAttempt, REVIEW, rewardLabel, reviewMilestones } from "./quarterly-review";
import { savedReport, weeklyFiling } from "./quarterly-filing";
import type { FiledMatch } from "../result/match-filing";
import "./quarterly-verdict.css";

export type Milestone = ReturnType<typeof reviewMilestones>[number];
/** How many of the week's milestones are paid. The career counts a week's milestones by rank (engine/economy/wallet.mjs
 * applyWeeklyBoss), so a rank paid under another Boss rules table counts as reached here too. */
const paidRanks = (week: string) => { const state = careerStore.get().state; return state ? weeklyMilestonesPaid(state, week) : 0; };
/** Whether the week has reached the milestone at `rank` (from the lowest): the best score passed it, or that rank is paid. */
export const reached = (week: string, best: number, milestones: readonly Milestone[], rank: number) => best >= milestones[rank].damage || rank < paidRanks(week);
/** The next milestone in `milestones`: the table of the Boss rules the attempt is dealt on (reviewMilestones). */
export const nextMilestone = (week: string, best: number, milestones: readonly Milestone[]) => milestones.find((_, rank) => !reached(week, best, milestones, rank));

export function RewardGap({ week, best, paid, milestones }: { week: string; best: number; paid: boolean; milestones: readonly Milestone[] }) {
  const next = nextMilestone(week, best, milestones);
  return <p className="qr-reward-gap">{!paid && "No milestone reached this time. "}{next ? `Next milestone: ${next.damage - best} more damage for ${rewardLabel(next)}.` : "All weekly milestones reached."}</p>;
}

/**
 * Under a finished attempt's result: the damage, the week's best, and any milestones it reached (paid once). The bout
 * was filed when it ended (`filed`, app/today/quarterly-filing.ts); a match filed before that filing existed is filed
 * here, once.
 */
export function QuarterlyVerdict({ week, damage, fighterId, resultId, attemptId, rounds, matchPayroll, bossRevision, filed }: { week: string; damage: number; fighterId: string; resultId: string; attemptId?: string; rounds: number; matchPayroll: Payroll | null; bossRevision?: number | null; filed?: FiledMatch | null }) {
  const { improved, previous, best, payroll } = weeklyFiling(filed, { week, damage, fighterId, resultId, bossRevision });
  useEffect(() => {
    if (attemptId && !careerStore.get().unsaved) closeCoachedAttempt(week, attemptId, savedReport(attemptId, damage, rounds, matchPayroll, payroll));
  }, [week, attemptId, damage, rounds, matchPayroll, payroll]);
  return <VerdictPanel label={REVIEW.title} eyebrow={REVIEW.title} onward={<LeadOn label="Back to the review" onPress={() => navigate({ page: "review" })} />}>
    <p><b>{damage} damage</b> to the {REVIEW.bossTitle}. {improved ? (previous ? `A new best this week (up from ${previous}).` : "Your first score this week.") : `Your best this week is still ${best}.`}</p>
    <RewardGap week={week} best={best} paid={Boolean(payroll?.eligible)} milestones={reviewMilestones(bossRevision ?? null)} />
    <FoldPay id="quarterly-milestone" label="Quarterly Review milestone" payroll={payroll}>{payroll?.eligible ? <PayrollReceipt payroll={payroll} startDelay={200} /> : null}</FoldPay>
  </VerdictPanel>;
}
