// The phone mat's Upgrade desk: the Market and the Belt check as one sheet with tabs.

import { useModalDialog } from "../ui/modal-dialog";
import { useBackCloses } from "../shell/use-back-closes";
import { useDeferredValue, useRef, type ReactNode } from "react";
import type { EngineCard } from "./clash-engine.ts";
import type { EngineAction } from "./engine-session.ts";
import { CardPicture, StatGlyph, tourCard, type DeskView, type MatCard } from "./mat-parts";
import { buyLabel, wearPrice } from "./durability";
import { useWearTable, WearGlyph } from "./durability-parts";
import { marketWhy } from "./why-chip.ts";
import { pressThenRun } from "./press-then-run.ts";

// ---------- Upgrade desk (phones) ----------

export type PhoneDeskProps = {
  view: DeskView;
  /** The Upgrade desk's steps, in order (app/mat/mat-view.ts ASCEND_STATIONS). */
  stations: readonly DeskView[];
  live: boolean;
  focus: number;
  market: { card: EngineCard; price: number; buy: EngineAction | null }[];
  belt: ReactNode;
  beltNote: string;
  promote: { label: string; open: () => void } | null;
  onView: (view: DeskView) => void;
  onBuy: (action: EngineAction) => void;
  onInspect: (card: MatCard) => void;
  onFinish: (() => void) | null;
  onClose: () => void;
};

const DESK_TAB: Record<DeskView, string> = { market: "Buy", belt: "Belt" };
const DESK_TITLE: Record<DeskView, string> = { market: "Market", belt: "Belt check" };

/**
 * The Upgrade desk on a phone: your Focus pinned at the top (it updates as you buy), the table's steps as tabs, the
 * Market as a grid of digital cards with their price and a Buy button, and Finish pinned to the thumb zone.
 */
export function PhoneDesk({ view, stations, live, focus, market, belt, beltNote, promote, onView, onBuy, onInspect, onFinish, onClose }: PhoneDeskProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const wearOn = useWearTable() === "on";
  useModalDialog(ref, true);
  useBackCloses("mat-desk", true, onClose);
  const inReach = market.filter((entry) => entry.buy).length;
  // The sheet answers the Ascend tap in its own frame (its head, Focus, tabs and End turn); the Market's card faces fill
  // the grid in the next, deferred pass (docs/decisions/speed-battle.md, B22).
  const filled = useDeferredValue(true, false);
  const notes: Record<DeskView, string> = { market: inReach ? `${inReach} in reach` : "none in reach", belt: beltNote };
  return <dialog ref={ref} className="pm-desk" aria-labelledby="pm-desk-title" onClose={onClose} onCancel={(event) => { event.preventDefault(); onClose(); }}>
    <header className="pm-desk-head">
      <div><span className="eyebrow">{live ? "Upgrade (Ascend)" : "Look only"}</span><h2 id="pm-desk-title">{DESK_TITLE[view]}</h2></div>
      <b className="pm-desk-focus" role="status" aria-live="polite" aria-label={`${focus} Focus to spend`}><StatGlyph stat="FP" /><span>{focus}</span><small>FOCUS</small></b>
      <button type="button" className="pm-icon pm-desk-close" onClick={onClose} aria-label="Close the Upgrade desk"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg></button>
    </header>
    <nav className="pm-desk-tabs" aria-label="Ascend steps">{stations.map((station) => <button type="button" key={station} data-tour={`desk-tab-${station}`} aria-current={view === station ? "step" : undefined} onClick={() => onView(station)}><b>{DESK_TAB[station]}</b><small>{notes[station]}</small></button>)}</nav>
    <div className="pm-desk-body">
      {view === "market" && wearOn && <p className="market-wear-note pm-desk-wear"><WearGlyph />Durability: Weapons and Armor cost their Wear price.</p>}
      {view === "market" && <ul className="pm-desk-market" aria-label="Market">
        {filled && market.map(({ card, price, buy }) => { const worn = wearOn && wearPrice(card) !== null; return <li key={card.instanceId} className={buy ? "is-affordable" : ""}>
          <button type="button" className="pm-desk-card" onClick={() => onInspect(card as MatCard)} aria-label={`Read ${card.name}`}><CardPicture card={card} price state={buy || !live ? undefined : { playable: false, why: marketWhy(price, focus) }} /></button>
          <button type="button" className="pm-desk-buy" {...tourCard("market-card", card)} disabled={!buy || !live} onClick={(event) => buy && pressThenRun(event.currentTarget, () => onBuy(buy))} aria-label={buy ? buyLabel(`Buy ${card.name}`, price, worn) : `${card.name} costs ${price} Focus${live && price > focus ? `, needs ${price - focus} more Focus` : ""}${worn ? ", Durability price" : ""}`}>
            {worn && <WearGlyph />}{!live ? <>Costs <span>{price}</span></> : buy ? <>Buy <span>{price}</span></> : price > focus ? <>Need <span>{price - focus}</span> more</> : <>Costs <span>{price}</span></>}
          </button>
        </li>; })}
      </ul>}
      {view === "belt" && <div className="pm-desk-station">{belt}</div>}
    </div>
    {onFinish && <footer className="pm-desk-foot">
      {promote && view !== "belt" && <button type="button" className="pm-desk-promote" onClick={promote.open}>{promote.label}</button>}
      <button type="button" className={`pm-desk-finish${promote ? " is-quiet" : ""}`} data-tour="desk-finish" onClick={(event) => pressThenRun(event.currentTarget, onFinish)}>{promote ? "End turn without promoting" : "End turn"}</button>
    </footer>}
  </dialog>;
}
