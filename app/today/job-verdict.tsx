// Under a Job Board bout's result: the client's verdict and, on a win, the contract fee (paid once per contract per
// day). Filed once per result, even when the result screen renders more than once.
import { jobCardName } from "./job-cards";
import { PayrollReceipt } from "../career/career-payroll";
import { parseContractEvent, tierOf } from "./job-board";
import { PUNCHES_PER_CARD } from "./job-progress";
import { settleContract, unsettled, type Settled } from "./job-settle";
import { navigate } from "../shell/routing";
import { FoldPay, LeadOn } from "../result/result-primary";

const shortCardName = (id: string) => jobCardName(id).split(",")[0];
const filedResults = new Map<string, Settled>();

/** Filed once per result, even when the result screen renders more than once. */
function fileResult(eventId: string, won: boolean, resultId: string, fighterId: string): Settled {
  const known = filedResults.get(resultId);
  if (known) return known;
  const parsed = parseContractEvent(eventId);
  const filed = parsed && won ? settleContract(parsed.day, parsed.contract, [fighterId]) : unsettled();
  filedResults.set(resultId, filed);
  return filed;
}

/** `filed`: what the mat filed when the match ended (app/result/match-kind-filers.ts); without it, the verdict files once. */
export function JobVerdict({ eventId, won, resultId, fighterId, filed }: { eventId: string; won: boolean; resultId: string; fighterId: string; filed?: Settled }) {
  const parsed = parseContractEvent(eventId);
  const { payroll, punch, punches, filledCard, trustedNow } = filed ?? fileResult(eventId, won, resultId, fighterId);
  if (!parsed) return null;
  const { contract } = parsed;
  const client = shortCardName(contract.client);
  return <section className="qr-verdict" aria-label="The Job Board">
    <span className="eyebrow">The Job Board · {tierOf(contract).label}</span>
    <p><b>{contract.title}</b>: {won
      ? `${client} signs off on the job.${payroll?.eligible ? "" : payroll?.reason === "already-paid" ? " The fee for this contract was already paid today." : ""}`
      : `${client} is disappointed, but the contract stays on the board until midnight.`}</p>
    {won && <p className="job-punch-line">{filledCard ? `Punch card #${filledCard} is full!` : `Punch card: ${punches} of ${PUNCHES_PER_CARD}.`}{trustedNow ? ` ${client} trusts you now: a classified record in their Personnel File is open.` : ""}</p>}
    <FoldPay id="contract-fee" label="Job Board contract fee" payroll={payroll}>{payroll?.eligible ? <PayrollReceipt payroll={payroll} startDelay={200} /> : null}</FoldPay>
    <FoldPay id="punch-card" label="Job Board punch card" payroll={punch}>{punch?.eligible ? <PayrollReceipt payroll={punch} startDelay={400} /> : null}</FoldPay>
    <LeadOn label="Back to the Job Board" onPress={() => navigate({ page: "jobs" })} />
  </section>;
}
