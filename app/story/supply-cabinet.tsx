// The Supply Cabinet (docs/collection-packs-plan.md, section 6): the Petty Cash balance that lifetime Merit fills, the
// items it buys as paper requisition slips (fixed price, the odds printed on any item with chance in it), and the last
// receipts. Buying asks once, inline; the receipt is saved before anything changes on screen. No timers, rotations,
// streaks or offers. Spending never touches Merit, so a Clearance Level never moves.
import { useState } from "react";
import type { CareerState } from "../career/career";
import { foilSheetLabel, foilSheets } from "../collection/foil-sheet-adapter";
import { usePaperToast } from "../ui/paper-toast-context";
import { BLOCKER_TEXT, buyItem, cashLabel, CURRENCY, shop, type ShopItem } from "../collection/shop";
import "./supply-cabinet.css";

const RECEIPTS_SHOWN = 5;

function RequisitionSlip({ item, state, onBought }: { item: ShopItem; state: CareerState; onBought: (item: ShopItem) => void }) {
  const [confirming, setConfirming] = useState(false);
  const toast = usePaperToast();
  const blocker = shop.buyBlocker(state, item.id);
  const left = shop.balance(state).left - item.price;
  const odds = shop.oddsLine(item);
  const buy = () => {
    const result = buyItem(item.id);
    setConfirming(false);
    if (result.error) { toast({ kind: "warning", eyebrow: "Supply Cabinet", title: "Not bought", message: BLOCKER_TEXT[result.error], duration: 4200 }); return; }
    onBought(item);
  };
  return <li className="requisition-slip">
    <div className="requisition-slip-head"><h3>{item.label}</h3><b className="requisition-price">{cashLabel(item.price)}</b></div>
    <p>{item.summary}</p>
    {odds ? <p className="requisition-odds"><b>Odds:</b> {odds}</p> : <p className="requisition-odds">No chance involved: you get exactly this.</p>}
    {confirming
      ? <div className="requisition-confirm" role="group" aria-label={`Confirm buying ${item.label}`}>
        <p>Buy a {item.label} for {cashLabel(item.price)}? You will have {cashLabel(left)} left.</p>
        <button type="button" className="button primary" onClick={buy}>Buy it</button>
        <button type="button" className="button ghost" onClick={() => setConfirming(false)}>Not now</button>
      </div>
      : <>
        <button type="button" className="button primary" disabled={Boolean(blocker)} onClick={() => setConfirming(true)} aria-describedby={blocker ? `why-${item.id}` : undefined}>Buy</button>
        {blocker && <small id={`why-${item.id}`} className="requisition-why">{BLOCKER_TEXT[blocker]}</small>}
      </>}
  </li>;
}

export function SupplyCabinet({ state }: { state: CareerState }) {
  const toast = usePaperToast();
  const balance = shop.balance(state);
  const receipts = [...(state.purchases ?? [])].reverse().slice(0, RECEIPTS_SHOWN);
  const label = (itemId: string) => shop.items.find((item) => item.id === itemId)?.label ?? itemId;
  const bought = (item: ShopItem) => toast({ kind: "stamp", eyebrow: "Supply Cabinet", title: `${item.label} filed`, message: item.kind === "booster-ticket" ? "A Booster Ticket is waiting at the Pack Counter." : `${foilSheetLabel(foilSheets(state) + item.count)} on file.`, duration: 3600 });
  return <section className="supply-cabinet" aria-labelledby="supply-cabinet-title">
    <header className="supply-cabinet-head">
      <div>
        <span className="eyebrow">Supply Cabinet</span>
        <h2 id="supply-cabinet-title">{balance.owed ? `You owe ${cashLabel(balance.owed)}` : cashLabel(balance.left)}</h2>
        <p>Every Merit you are paid adds {shop.currency.perMerit === 1 ? "one" : shop.currency.perMerit} {CURRENCY}. Spending it never lowers your level.</p>
      </div>
      <p className="supply-cabinet-sheets"><b>{foilSheets(state)}</b> {foilSheets(state) === 1 ? "Foil Sheet" : "Foil Sheets"} on file</p>
    </header>
    {balance.owed > 0 && <p className="supply-cabinet-owed" role="note">{BLOCKER_TEXT.owed}</p>}
    <ul className="supply-cabinet-items">{shop.items.map((item) => <RequisitionSlip key={item.id} item={item} state={state} onBought={bought} />)}</ul>
    {receipts.length > 0 && <details className="supply-cabinet-receipts">
      <summary>Last {receipts.length} {receipts.length === 1 ? "receipt" : "receipts"}</summary>
      <ul>{receipts.map((receipt) => <li key={receipt.id}><span>{label(receipt.item)}</span><b>−{cashLabel(receipt.price)}</b>{receipt.at && <time dateTime={receipt.at}>{new Date(receipt.at).toLocaleDateString()}</time>}</li>)}</ul>
    </details>}
    <p className="supply-cabinet-fine">Fixed prices, the same for everyone. Collection items only: nothing that changes a match.</p>
  </section>;
}
