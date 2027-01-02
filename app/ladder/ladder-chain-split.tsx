// Auto-continue's split stage on the Corporate Ladder (docs/briefs/ladder-auto-continue-board.md): while Standing
// Orders play, the run view keeps the board on screen (ladder-floor-map.tsx, live) and this lays out the rest as one
// fixed screen: a pane under the board that shows the bout reel inline (ladder-reel-slot.tsx ChainReel) or, between
// bouts, who is up next and what just happened, and one control bar that never moves. Presentation only: the loop, the
// filing and Take over stay app/mat/use-auto-continue.ts's (each bout still files once, when its reel closes).
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import type { AutoContinue } from "../mat/use-auto-continue";
import { chainTally, logBeforeReel } from "../mat/auto-continue";
import { CampaignControlStatus } from "../ui/campaign-control-status";
import { radioArrowKeys } from "../ui/radio-keys";
import { boutSetup, currentStop, isFight, type FieldRun } from "./ladder-run";
import { placeLine, StopIcon, stopLabel } from "./ladder-map";
import { OrdersLog } from "./ladder-orders-ui";
import { presetById, type OrderLogEntry } from "./ladder-orders";
import { shortName } from "./ladder-fighters";
import { FieldVersus } from "./ladder-stop-panel";
import { ChainReel, type ReelRate } from "./ladder-reel-slot";
import { chainReelSpeed, keepChainReelSpeed } from "./ladder-reel-speed";
import { autoStyleById } from "../mat/auto-styles";
import { useShellHold } from "../shell/shell-busy-hooks";
import "./ladder-chain-split.css";
import { formatAmount } from "../ui/amount";

const RATES: ReelRate[] = [0, 1, 2, 4];
const RATE_WORDS: Record<ReelRate, string> = { 0: "Step", 1: "1×", 2: "2×", 4: "4×" };

/**
 * Between bouts the reel's footer slots stay where the reel will put them: Speed is live (it sets the next reel's rate),
 * Take over and Skip wait, marked unavailable, so nothing in the bar or the pane shifts when a bout starts or ends.
 */
function IdleReelControls({ speed, onSpeed }: { speed: ReelRate; onSpeed: (rate: ReelRate) => void }) {
  return <footer className="bout-reel__controls chain-split__idle">
    <div className="bout-reel__speeds" role="radiogroup" aria-label="Playback speed for the next bout" onKeyDown={radioArrowKeys}>
      {RATES.map((rate) => <button key={rate} type="button" role="radio" aria-checked={speed === rate} tabIndex={speed === rate ? 0 : -1} className="button ghost" onClick={() => onSpeed(rate)}>{RATE_WORDS[rate]}</button>)}
    </div>
    <button type="button" className="button ghost bout-reel__takeover" aria-disabled="true">Take over</button>
    <button type="button" className="button ghost bout-reel__skip" aria-disabled="true">Skip to the end</button>
  </footer>;
}

/** Between steps: the matchup when the next stop is a fight, else the stop the orders are deciding; then the last step. */
function BetweenCard({ run }: { run: FieldRun }) {
  const stop = currentStop(run);
  const log = run.orderLog ?? [];
  return <div className="chain-split__between">
    {stop && isFight(stop.kind)
      ? <><p className="chain-split__next">Next: {stopLabel(stop)}</p><FieldVersus run={run} setup={boutSetup(run)} /></>
      : stop && <p className="chain-split__slip"><StopIcon kind={stop.deck ?? stop.kind} /><b>{stopLabel(stop)}</b><span>Orders deciding…</span></p>}
    {log.length > 0 && <div className="chain-split__just-now"><span className="eyebrow">Just now</span><OrdersLog entries={log} limit={1} label="Just now" /></div>}
  </div>;
}

/**
 * Brief or Watch from here (owner-path pass #6, the player's choice): the other view for the rest of the chain. Its
 * name says what a press does; the view in play is the pane's own (the reel, or the Brief lines).
 */
function ViewFromHere({ chain, className }: { chain: AutoContinue; className: string }) {
  const next = chain.view === "brief" ? "watch" : "brief";
  return <button type="button" className={className} onClick={() => chain.viewFromHere(next)}>{next === "brief" ? "Brief from here" : "Watch from here"}</button>;
}

/** The log, behind a button in the bar: its newest lines over the pane (never over the board). Escape closes it. */
function LogDrawer({ entries: lines, chain }: { entries: readonly OrderLogEntry[]; chain: AutoContinue }) {
  const [seen, setSeen] = useState(lines.length);
  const unread = Math.max(0, lines.length - seen);
  const closeOnEscape = (event: KeyboardEvent<HTMLDetailsElement>) => {
    if (event.key !== "Escape" || !event.currentTarget.open) return;
    event.preventDefault();
    event.currentTarget.open = false;
    event.currentTarget.querySelector("summary")?.focus();
  };
  return <details className="chain-split__log" onKeyDown={closeOnEscape} onToggle={(event) => { if (event.currentTarget.open) setSeen(lines.length); }}>
    <summary>Log{unread > 0 && <> · <b>{unread}</b><span className="sr-only"> new</span></>}</summary>
    <div className="chain-split__log-panel">
      {/* The orders can be changed from here on every screen (the bar's line is not shown where there is no room). */}
      <button type="button" className="button ghost chain-split__log-orders" aria-haspopup="dialog" onClick={chain.editOrders}>Edit orders</button>
      <ViewFromHere chain={chain} className="button ghost chain-split__log-orders" />
      <OrdersLog entries={lines} limit={20} />
    </div>
  </details>;
}

/**
 * The bar's line: the Merit the orders' bouts have paid this run (the header's chip is small and scrolls with the board;
 * not a live region, as each bout's own stamp is announced), and the orders in play, by their Auto style, with Edit
 * (owner-path pass #5: the first press starts on the recommended orders, and this says which and opens them).
 */
function ChainLine({ run, chain }: { run: FieldRun; chain: AutoContinue }) {
  return <div className="chain-split__line">
    <p className="chain-split__total"><b>+{formatAmount(chainTally(run).merit)} Merit</b> this run</p>
    <ViewFromHere chain={chain} className="chain-split__view" />
    <button type="button" className="chain-split__orders" aria-haspopup="dialog" onClick={chain.editOrders}>Orders: <b>{autoStyleById(chain.orders.style).name}</b> <span aria-hidden="true">·</span> {presetById(chain.orders.preset).label} <span aria-hidden="true">·</span> <span className="chain-split__edit">edit</span></button>
  </div>;
}

export function ChainSplit({ run, chain }: { run: FieldRun; chain: AutoContinue }) {
  // The chain is mounted only while it runs: like Story's autopilot, it holds the shell, so the sign-in memo waits.
  useShellHold("autopilot");
  const heading = useRef<HTMLHeadingElement>(null);
  const [speed, setSpeed] = useState<ReelRate>(chainReelSpeed);
  const pickSpeed = (rate: ReelRate) => { keepChainReelSpeed(rate); setSpeed(rate); };
  // The chain starts: focus goes once to the split's heading, and the board (with the pane and bar under or beside it)
  // comes into view at once: Auto-continue is pressed low on the page, which would leave the board scrolled away.
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    heading.current?.closest(".field-board")?.scrollIntoView({ block: "start", behavior: "auto" });
  }, []);
  const log = run.orderLog ?? [];
  const brief = chain.view === "brief";
  return <>
    <h2 ref={heading} tabIndex={-1} className="sr-only">Auto-continue: {shortName(run.fighterId)}, {placeLine(run)}</h2>
    <div className="chain-split__pane">
      {brief ? <div className="chain-split__brief"><OrdersLog entries={log} limit={20} /></div>
        : chain.reel ? <ChainReel chain={chain} speed={speed} onSpeed={pickSpeed} />
        : <div className="chain-split__waiting"><BetweenCard run={run} /><IdleReelControls speed={speed} onSpeed={pickSpeed} /></div>}
    </div>
    <div className="chain-split__bar" role="group" aria-label="Auto-continue controls" ref={chain.ticker} tabIndex={-1}>
      <CampaignControlStatus className="chain-split__tape" owner="orders" next={chain.handBack ? "You take the next bout." : brief ? "Brief view." : "Watch view."} />
      <ChainLine run={run} chain={chain} />
      <button type="button" className="button primary chain-split__stop" onClick={chain.stopNow}>Stop</button>
      <button type="button" className="button ghost chain-split__hand-back" aria-pressed={chain.handBack} onClick={chain.toggleHandBack}>
        {/* A short screen shows "Me next"; the button's name stays the whole phrase. */}
        <span className="chain-split__long">Fight the next bout myself</span><span className="chain-split__short" aria-hidden="true">Me next</span>
      </button>
      <LogDrawer entries={chain.reel ? logBeforeReel(log) : log} chain={chain} />
    </div>
  </>;
}
