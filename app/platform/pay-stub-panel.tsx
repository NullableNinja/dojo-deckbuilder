// The Pay stub's lines (app/career/pay-stub-lines.ts): a name, the amount held and one line on what it is for. Loaded when
// the fold in the Field Agent card opens.
import type { CareerState } from "../career/career";
import { amountWords, payStubLines } from "../career/pay-stub-lines.ts";
import { shop } from "../collection/shop";
import "./pay-stub.css";

/** The Supply Cabinet balance, or what is owed as a negative (two devices spent the same cash). */
const holdings = { pettyCash: (state: CareerState) => { const balance = shop.balance(state); return balance.owed ? -balance.owed : balance.left; } };

export default function PayStubPanel({ career }: { career: CareerState | null }) {
  return <dl className="pay-stub-lines">
    {payStubLines(career, holdings).map((line) => <div key={line.id} className="pay-stub-line">
      <dt><b>{line.name}</b>{line.amount !== null && <span className="pay-stub-amount">{amountWords(line.amount)}</span>}</dt>
      <dd>{line.gist}</dd>
    </div>)}
  </dl>;
}
