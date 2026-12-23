// Under a Job Board bout's result: the client's verdict and, on a win, the contract fee (paid once per contract per
// day). It only shows what the mat filed when the match ended (app/result/match-kind-filers.ts): that filer is the one
// settle path, so a verdict never pays anything itself.
import { jobCardName } from "./job-cards";
import { PayrollReceipt } from "../career/career-payroll";
import { BACKUP_LOSSES, RETRY_FOCUS, boardDay, contractDeadline, tierOf } from "./job-board";
import { parseContractEvent } from "./job-bout";
import { BONUS_CLAUSE_BY_HAND_ONLY, BONUS_CLAUSE_PAY, grantWords, PUNCH_PRIZE } from "./job-pay";
import { PUNCHES_PER_CARD } from "./job-progress";
import { unsettled, type BonusFiling, type Settled } from "./job-settle";
import { navigate } from "../shell/routing";
import { FoldPay, LeadOn } from "../result/result-primary";
import { VerdictPanel } from "../ui/verdict-panel";
import { winPayOf, winPayWords } from "../result/win-pay";
import type { Payroll } from "../career/career";

const shortCardName = (id: string) => jobCardName(id).split(",")[0];
const deadlineLabel = new Intl.DateTimeFormat(undefined, { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });

/** The bonus clause's line: met and paid, met by Auto or on a rematch (no pay), or missed. */
function bonusLine({ label, met, pay, byHand }: BonusFiling) {
  if (!met) return `Bonus clause missed: ${label}.`;
  if (pay?.eligible) return `Bonus clause met: ${label}. It pays ${grantWords(BONUS_CLAUSE_PAY, "a bonus")}.`;
  if (!byHand && BONUS_CLAUSE_BY_HAND_ONLY) return `Bonus clause met: ${label}, but Auto played this bout, so it pays nothing.`;
  return `Bonus clause met: ${label}. It pays only with the contract's fee, once a day.`;
}
/** `filed`: what the mat filed when the match ended (app/result/match-kind-filers.ts); without it, nothing was paid. */
/** `matchPayroll`: what the bout itself paid; with the fee, the win line in the words the card used before the fight. */
export function JobVerdict({ eventId, won, filed, matchPayroll = null }: { eventId: string; won: boolean; filed?: Settled; matchPayroll?: Payroll | null }) {
  const parsed = parseContractEvent(eventId);
  const { payroll, punch, fullBoard, clearedBoard, punches, filledCard, trustedNow, bonus, losses = 0 } = filed ?? unsettled();
  if (!parsed) return null;
  const { contract } = parsed;
  const client = shortCardName(contract.client);
  const deadline = contractDeadline(parsed.day, contract);
  const today = boardDay();
  const expired = deadline !== null && deadline < today;
  return <VerdictPanel label="The Job Board" eyebrow={`The Job Board · ${tierOf(contract).label}`} onward={<LeadOn label="Back to this contract" onPress={() => navigate({ page: "jobs", posting: { day: parsed.day, contractId: contract.id } })} />}>
    <p><b>{contract.title}</b>: {won
      ? `${client} signs off on the job.${payroll?.eligible ? "" : payroll?.reason === "already-paid" ? " The fee for this contract was already paid today." : ""}`
      : `${client} withholds sign-off.`}</p>
    {!won && deadline && <p>{deadline === today ? "This posting ends tonight at local midnight." : `This posting ${expired ? "closed" : "ends"} at the end of ${deadlineLabel.format(new Date(deadline))}.`}</p>}
    {!won && !expired && losses > 0 && <p>Retries start with a fresh shuffle and +{RETRY_FOCUS} Focus.{losses >= BACKUP_LOSSES ? " You can also send three fighters to clear this job from the board." : ` After ${BACKUP_LOSSES} losses, you can send a team to clear it.`}</p>}
    {won && payroll?.eligible && <p className="job-win-pay">This win paid {winPayWords(winPayOf(matchPayroll, payroll), false)}.</p>}
    {won && <p className="job-punch-line">{clearedBoard ? "Full board: all three of the day's contracts are done. " : ""}{filledCard ? `Punch card #${filledCard} is full: ${grantWords(PUNCH_PRIZE, "a prize")}!` : `Punch card: ${punches} of ${PUNCHES_PER_CARD}.`}{trustedNow ? ` ${client} trusts you now: a classified record in their Personnel File is open.` : ""}</p>}
    {won && bonus && <p className="job-bonus-line">{bonusLine(bonus)}</p>}
    <FoldPay id="contract-fee" label="Job Board contract fee" payroll={payroll}>{payroll?.eligible ? <PayrollReceipt payroll={payroll} startDelay={200} /> : null}</FoldPay>
    <FoldPay id="bonus-clause" label="Job Board bonus clause" payroll={bonus?.pay ?? null}>{bonus?.pay?.eligible ? <PayrollReceipt payroll={bonus.pay} startDelay={250} /> : null}</FoldPay>
    <FoldPay id="full-board" label="Job Board full-board bonus" payroll={fullBoard}>{fullBoard?.eligible ? <PayrollReceipt payroll={fullBoard} startDelay={300} /> : null}</FoldPay>
    <FoldPay id="punch-card" label="Job Board punch card" payroll={punch}>{punch?.eligible ? <PayrollReceipt payroll={punch} startDelay={400} /> : null}</FoldPay>
  </VerdictPanel>;
}
