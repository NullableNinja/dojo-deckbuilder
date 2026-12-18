// How a reward reads on receipts and results: Merit with any tickets and stubs, and the points toward Clearance.
import { plural } from "./career-labels.ts";
import "./reward-amounts.css";

/** Historical receipts keep direct Clearance. Current result receipts can also include ticket exchanges. */
export function ClearanceEarned({ points, className }: { points: number; className?: string }) {
  return <p className={className}><b>+{points.toLocaleString()}</b> toward Clearance</p>;
}

export function RewardAmounts({ merit, counted, tickets = 0, stubs = 0 }: { merit: number; counted?: number; tickets?: number; stubs?: number }) {
  const extras = [tickets ? plural(tickets, "Booster Ticket") : "", stubs ? plural(stubs, "Ticket Stub") : ""].filter(Boolean);
  return <div className="reward-amounts">
    <p><b>+{merit.toLocaleString()}</b> Merit{extras.length > 0 && ` · ${extras.join(" · ")}`}</p>
    {counted !== undefined && <ClearanceEarned points={counted} />}
  </div>;
}
