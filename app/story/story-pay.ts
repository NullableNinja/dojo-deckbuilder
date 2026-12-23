// What a Story Mode v2 bout the computer played pays (owner, Dec 12: "does the story mode not award any merit with auto
// on?"). Watch and Quick-file play the bout in the app, not on the mat, so no match filer runs for them: this files
// their receipt in the career once, through the one reward door (careerStore.fileResult; the receipt is built by
// app/story/story-bout-play.ts storyReceipt) and says what it paid. Story Mode is exempt from
// the Timesheet (content/packs.json earnRules.timesheet.exempt), so the payroll is never capped by it.
import { careerStore, economy, type CareerStore, type Payroll } from "../career/career.ts";
import type { AutoReceipt } from "./story-bout-play.ts";
import { timesheetExemptWords } from "../career/timesheet-words.ts";
import { boutMerit, type BoutMerit } from "../result/finished-bouts.ts";
import { storyMeritForecast } from "../replay/replay-merit.ts";
import { formatAmount } from "../ui/amount.ts";
import { refusalWords } from "../career/payroll-refusals.ts";

/** Story Mode v2's match event kind (app/story/story-launch.ts SAGA_EVENT). */
const SAGA_EVENT = "saga";

/**
 * Files the receipt through the reward door (once per bout: the career refuses an id it has paid). The door is the
 * career gate: without a career it pays nothing and says why. Null without a receipt.
 */
export function payStoryAuto(receipt: AutoReceipt | null | undefined, store: Pick<CareerStore, "fileResult"> = careerStore): Payroll | null {
  return receipt ? store.fileResult(receipt) : null;
}

/** The board's ticker line for what was paid: "+68 Merit · Story Mode: not counted against your daily Timesheet". */
export function payNote(payroll: Payroll | null): string | null {
  if (!payroll?.eligible || payroll.merit <= 0) return null;
  return meritNote(boutMerit(payroll));
}

const NO_MERIT: Partial<Record<NonNullable<BoutMerit["reason"]>, string>> = {
  "already-paid": "Merit already filed for this bout",
  "too-short": "0 Merit · bout ended before the minimum rounds",
  "no-career": "0 Merit · career storage unavailable",
  "unlock-everything": "0 Merit · everything unlocked",
};

/** Words for the actual payout, including a zero with its cause. */
/**
 * What the reel says a bout paid, as it is filed (a screen reader hears it while the reel is open; every bout says it,
 * scripts/check/sr-path.mjs): "68 Merit filed.", or, when it paid nothing, why in the payroll's own words ("Quick K.O.: no
 * Merit filed.", the stamp the result's receipt shows), so no one is left wondering.
 */
export function filedWords(payroll: Payroll): string {
  if (payroll.merit > 0) return `${formatAmount(payroll.merit)} Merit filed.`;
  if (boutMerit(payroll)?.replay) return "Replay allowance used: no Merit filed.";
  return payroll.reason ? `${refusalWords(payroll.reason).stamp}: no Merit filed.` : "No Merit filed.";
}

export function meritNote(pay: BoutMerit | undefined) {
  if (!pay) return null;
  if (pay.merit > 0) return `+${formatAmount(pay.merit)} Merit${pay.timesheetExempt ? ` · ${timesheetExemptWords()}` : ""}`;
  if (pay.replay) return "0 Merit · replay allowance used";
  return NO_MERIT[pay.reason ?? "open-dojo"] ?? "0 Merit for this bout";
}

/**
 * The one line Story shows where the player picks Watch, its speed or Quick-file, while Story's Auto pays as by hand
 * (earnRules.autoPlay.handRateEvents, and earnRules.fullPay: Story is bounded by its content, so its Auto always pays in
 * full). Level credit counts the time watched: a skipped bout counts at the unwatched weight. Null if the rules ever
 * give Story's Auto a lower rate.
 */
export function storyAutoPayLine(): string | null {
  return economy.autoMeritShare(SAGA_EVENT) >= 1 ? "Watch at any speed: Auto earns the bout's full pay, level credit included. Quick-file pays the same Merit, and counts the time you watched. Playing it yourself adds a Hands-on bonus." : null;
}

/**
 * How the bout card words Watch's and Quick-file's rate: "Full Merit" while Story's Auto pays as by hand (the card shows
 * storyAutoPayLine under its ways once, so the Career Merit note adds nothing).
 */
function autoRateWords(share: number) {
  if (share >= 1) return { autoRate: "", autoWay: "Full Merit" };
  const percent = Math.round(100 * share);
  return { autoRate: `Hand play earns the full rate. Watch and Quick-file start at the ${percent}% Auto rate. Take over to raise it for the turns you play.`, autoWay: `${percent}% Auto rate` };
}

/**
 * The bout card's pay terms. `replay` and `act` come from the economy's forecast for this fight (its replay share and
 * its act's pay scale, earnRules.storyActs), the same rules its receipt is paid by.
 */
export function storyPayTerms(chapterId: string | undefined, chapterWon: boolean, slot?: string, act?: string | null) {
  const rules = economy.packs.earnRules;
  const forecast = chapterId ? storyMeritForecast(SAGA_EVENT, chapterId, chapterWon ? 1 : 0, slot, act ?? undefined) : { replay: null, act: null };
  return {
    minRounds: Number(rules.eligibility.minimumCompletedRounds),
    ...autoRateWords(economy.autoMeritShare(SAGA_EVENT)),
    payLine: storyAutoPayLine(),
    replay: forecast.replay,
    act: forecast.act,
  };
}
