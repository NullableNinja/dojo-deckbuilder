// The reward history on Today: recent receipts, each titled by where the reward came from.
import { useState } from "react";
import { economy } from "./career.ts";
import { clearanceGoalLabel } from "./clearance-words";
import { RewardAmounts } from "./reward-amounts";
import { rewardTitle } from "./reward-titles.ts";
import { useCareer } from "./use-career";
import "./reward-history.css";
import { formatAmount } from "../ui/amount.ts";

const when = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });


export default function RewardHistory() {
  const { state } = useCareer();
  const [expanded, setExpanded] = useState(false);
  const receipts = state ? [...state.receipts].reverse() : [];
  const progress = state && economy.progressOf(state);
  const remaining = progress && progress.next !== null ? Math.max(0, progress.span - progress.into) : null;
  return <section className="reward-history" aria-label="Recent rewards">
    {progress && <p><b>Clearance Level {progress.level}</b>{remaining !== null && ` · ${formatAmount(remaining)} points to ${clearanceGoalLabel(progress, true)}`}</p>}
    {receipts.length === 0 ? <p>No rewards filed yet. Finish an eligible career activity to see its pay here.</p> : <>
      <p>Clearance shows points from each reward. Ticket exchanges appear on the bout’s full receipt.</p>
      <ol>{receipts.slice(0, expanded ? receipts.length : 8).map((receipt) => {
        const at = receipt.at ? new Date(receipt.at) : null;
        return <li key={receipt.matchId}>
          <h2>{rewardTitle(receipt)}</h2>
          {at && Number.isFinite(at.getTime()) && <time dateTime={receipt.at ?? undefined}>{when.format(at)}</time>}
          <RewardAmounts merit={receipt.merit} counted={receipt.counted} tickets={receipt.tickets} stubs={receipt.stubs} />
        </li>;
      })}</ol>
      {receipts.length > 8 && <button type="button" className="button ghost" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>{expanded ? "Show recent receipts only" : `Show ${receipts.length - 8} older receipts`}</button>}
    </>}
  </section>;
}
