// How a reward reads on receipts and results: Merit with any tickets and stubs, and the Merit that counts toward your level.
import { plural } from "./career-labels.ts";
import "./reward-amounts.css";
import { formatAmount } from "../ui/amount.ts";

/** Historical receipts keep direct Clearance. Current result receipts can also include ticket exchanges. */
function ClearanceEarned({ points }: { points: number }) {
  return <p><b>+{formatAmount(points)}</b> toward your level</p>;
}

export function RewardAmounts({ merit, counted, tickets = 0, stubs = 0 }: { merit: number; counted?: number; tickets?: number; stubs?: number }) {
  const extras = [tickets ? plural(tickets, "Booster Ticket") : "", stubs ? plural(stubs, "Ticket Stub") : ""].filter(Boolean);
  return <div className="reward-amounts">
    <p><b>+{formatAmount(merit)}</b> Merit{extras.length > 0 && ` · ${extras.join(" · ")}`}</p>
    {counted !== undefined && <ClearanceEarned points={counted} />}
  </div>;
}
