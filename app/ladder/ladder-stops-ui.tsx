// The Corporate Ladder's richer stops and half floors, on screen (docs/ladder-v2/contract.md, "UI components"): the
// Building Notice slip, the fork's route cards and their Details sheet, the merchant, the grudge-match sheet and its
// result, the three-way choice (Coffee Break, Infirmary, landings, doors), twist and Case chips, the Petty Cash chip,
// and the half-floor map pieces (a half step on the rung strip, the vertical half-floor path with its fork).
// Presentation only: every component takes plain props and calls back. Nothing here reads the run (app/ladder/ladder-run.ts)
// or decides anything; the page passes in what to show and acts on the callbacks.
import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from "react";
import { useModalDialog } from "../ui/modal-dialog";
import "./ladder-stops.css";

/* ---------------------------------------------------------------- shared bits */

const stroke = { fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" } as const;

/** Line icons for the half floor's own kinds of stop. Any other kind falls back to a plain node. */
export const HALF_FLOOR_ICONS: Record<string, ReactNode> = {
  landing: <path {...stroke} d="M4 20h5v-5h5v-5h6M4 20V4" />,
  fork: <path {...stroke} d="M12 21v-7M12 14 6 8M12 14l6-6M6 8V4M6 4 3.5 6.5M6 4l2.5 2.5M18 8V4M18 4l-2.5 2.5M18 4l2.5 2.5" />,
  rival: <path {...stroke} d="M5 19 15 9M15 9l2-5 3 3-5 2M19 19 9 9M9 9 7 4 4 7l5 2" />,
  shop: <><path {...stroke} d="M4 9h16l-1 11H5zM8 9V7a4 4 0 0 1 8 0v2" /><path {...stroke} d="M10 14h4" /></>,
  "coffee-break": <path {...stroke} d="M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 11h2a2 2 0 0 1 0 4h-2M8 3v3M12 3v3" />,
  door: <><path {...stroke} d="M6 21V3h12v18M4 21h16" /><circle cx="15" cy="12" r="1.2" fill="currentColor" /></>,
  errand: <path {...stroke} d="M7 4h10v17H7zM10 4V2h4v2M10 10h4M10 14h4M10 18h2" />,
  wager: <><circle {...stroke} cx="12" cy="12" r="8" /><path {...stroke} d="M12 7v10M9.5 9.5c0-1 1-1.5 2.5-1.5s2.5.6 2.5 1.6c0 2.4-5 1.4-5 3.8 0 1 1 1.6 2.5 1.6s2.5-.5 2.5-1.5" /></>,
  infirmary: <path {...stroke} d="M10 4h4v6h6v4h-6v6h-4v-6H4v-4h6z" />,
  corridor: <><rect {...stroke} x="3" y="9" width="10" height="10" rx="2" /><path {...stroke} d="M11 5.5 15.5 3l5.5 5.5-2.5 4.5" /><circle cx="8" cy="14" r="1.2" fill="currentColor" /><circle cx="16.5" cy="7.5" r="1.1" fill="currentColor" /></>,
  boon: <path {...stroke} d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M18 6l-2.5 2.5M8.5 15.5 6 18" />,
  event: <><path {...stroke} d="M9.2 9a3 3 0 1 1 4.3 2.7c-.9.5-1.5 1.2-1.5 2.3M12 18h.01" /><circle {...stroke} cx="12" cy="12" r="9" /></>,
};
const defaultIcon = (kind: string) => <svg className="lstop-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">{HALF_FLOOR_ICONS[kind] ?? HALF_FLOOR_ICONS.event}</svg>;

/** Petty Cash, said the same way everywhere ("1 Petty Cash", "4 Petty Cash"). */
export const cashWords = (amount: number) => `${amount} Petty Cash`;

/**
 * A sheet over the page: a native modal <dialog> (focus stays inside it, Escape closes it), and focus goes back to
 * whatever opened it when it closes, however it closes.
 */
function Sheet({ open, onClose, labelledBy, className = "", initialFocus, returnFocus, children }: {
  open: boolean; onClose: () => void; labelledBy: string; className?: string;
  /** What takes focus when the sheet opens (else the first focusable thing in it). */
  initialFocus?: RefObject<HTMLElement | null>;
  /** Where focus goes on close when nothing opened the sheet (it opened on arrival, so the opener was the page body). */
  returnFocus?: RefObject<HTMLElement | null>;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const opener = useRef<Element | null>(null);
  if (open && !opener.current && typeof document !== "undefined") opener.current = document.activeElement;
  useModalDialog(ref, open);
  useEffect(() => {
    if (open) { initialFocus?.current?.focus(); return; }
    const back = opener.current;
    opener.current = null;
    const target = back instanceof HTMLElement && back.isConnected && back !== document.body ? back : returnFocus?.current;
    target?.focus();
  }, [open, initialFocus, returnFocus]);
  return <dialog ref={ref} className={`lstop-sheet ${className}`.trim()} aria-labelledby={labelledBy}
    onCancel={(event) => { event.preventDefault(); onClose(); }}
    onClose={() => { if (open) onClose(); }}
    onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="lstop-sheet__paper">{children}</div>
  </dialog>;
}

const CloseButton = ({ onClose, label }: { onClose: () => void; label: string }) =>
  <button type="button" className="lstop-sheet__close" aria-label={label} onClick={onClose}><span aria-hidden="true">×</span></button>;

/* ---------------------------------------------------------------- the Building Notice */

/**
 * The day's Building Notice: a taped slip, one plain line. Full size at the run's start; `compact` is the strip on the
 * floor header, still taped and still the whole line, so it cannot be missed. The line already names the notice
 * ("Today: All-Hands Meeting …"), so the title is only the slip's accessible name, never printed above it.
 */
export function NoticeSlip({ title, line, compact = false }: { title: string; line: string; compact?: boolean }) {
  return <aside className={`lstop-notice${compact ? " lstop-notice--compact" : ""}`} aria-label={`Building Notice: ${title}`}>
    <span className="lstop-notice__tape" aria-hidden="true" />
    <span className="lstop-notice__stamp">Building Notice</span>
    <p className="lstop-notice__line">{line}</p>
  </aside>;
}

/* ---------------------------------------------------------------- the fork's route cards */

type RouteStamp = "fight" | "quiet" | "risk";
type RouteStop = {
  /** What the stop is, in a word or two ("Grudge match", "Office Pool"). */
  label: string;
  /** The short tag beside it ("Off the clock", "Pays off at the door"). */
  chip?: string;
  /** The sentence the Details sheet shows for it. */
  text?: string;
  /** Its kind, for the icon (landing, rival, shop, errand, wager, …). */
  kind?: string;
};
type RouteLane = { id: string; name: string; stamp: RouteStamp; stops: readonly RouteStop[]; prize: string };

const STAMP_WORD: Record<RouteStamp, string> = { fight: "Fight", quiet: "Quiet", risk: "Risk" };
const stopsWords = (count: number) => `${count} stop${count === 1 ? "" : "s"}`;

type RouteResources = { hp: number; maxHp: number; pettyCash: number };

function RouteComparison({ lanes, resources }: { lanes: readonly RouteLane[]; resources?: RouteResources }) {
  return <details className="lstop-route-compare" onToggle={(event) => { if (event.currentTarget.open) event.currentTarget.scrollIntoView({ block: "start" }); }}>
    <summary>Compare both routes</summary>
    {resources && <p className="lstop-route-compare__kit">You carry <b>{resources.hp}/{resources.maxHp} HP</b> and <b>{resources.pettyCash} Petty Cash</b>.</p>}
    <table aria-label="Route comparison">
      <thead><tr><td />{lanes.map((lane) => <th scope="col" key={lane.id}>{lane.name}<small>{STAMP_WORD[lane.stamp]}</small></th>)}</tr></thead>
      <tbody>
        {Array.from({ length: Math.max(...lanes.map((lane) => lane.stops.length)) }, (_, at) => <tr key={at}>
          <th scope="row">Stop {at + 1}</th>
          {lanes.map((lane) => {
            const stop = lane.stops[at];
            return <td key={lane.id}>{stop ? <><b>{stop.label}</b>{(stop.text || stop.chip) && <span>{stop.text || stop.chip}</span>}</> : "—"}</td>;
          })}
        </tr>)}
        <tr><th scope="row">Prize</th>{lanes.map((lane) => <td key={lane.id}>{lane.prize}</td>)}</tr>
      </tbody>
    </table>
  </details>;
}

function RouteCard({ lane, state, onChoose, onDetails }: {
  lane: RouteLane; state: "open" | "chosen" | "passed"; onChoose: () => void; onDetails: () => void;
}) {
  const titleId = useId();
  return <li className={`lstop-route is-${lane.stamp} is-${state}`}>
    <div className="lstop-route__top">
      <span className="lstop-stamp">{STAMP_WORD[lane.stamp]}</span>
      <span className="lstop-route__count">{stopsWords(lane.stops.length)}</span>
    </div>
    <h3 id={titleId} className="lstop-route__name">{lane.name}{state === "chosen" && <span className="sr-only"> (your route)</span>}{state === "passed" && <span className="sr-only"> (not taken)</span>}</h3>
    <ol className="lstop-route__stops">
      {lane.stops.map((stop, index) => <li key={index}>
        <span className="lstop-route__stop">{stop.label}</span>
        {stop.chip && <span className="lstop-chip">{stop.chip}</span>}
      </li>)}
    </ol>
    <p className="lstop-route__prize"><span>Prize</span> {lane.prize}</p>
    <div className="lstop-route__actions">
      {state === "open"
        ? <button type="button" className="button primary" onClick={onChoose}>Take {lane.name}</button>
        : <span className="lstop-route__picked" aria-hidden="true">{state === "chosen" ? "Your route" : "Route skipped"}</span>}
      <button type="button" className="button ghost" aria-haspopup="dialog" onClick={onDetails}>See stops<span className="sr-only"> on {lane.name}</span></button>
    </div>
  </li>;
}

/** Every stop of one route, described: what the Details button opens. Escape or Close returns to the button. */
export function RouteDetailsSheet({ lane, open, onClose, onChoose }: { lane: RouteLane | null; open: boolean; onClose: () => void; onChoose?: () => void }) {
  const titleId = useId();
  return <Sheet open={open && Boolean(lane)} onClose={onClose} labelledBy={titleId} className="lstop-sheet--route">
    {lane && <>
      <header className="lstop-sheet__head">
        <span className={`lstop-stamp is-${lane.stamp}`}>{STAMP_WORD[lane.stamp]}</span>
        <h2 id={titleId}>{lane.name}</h2>
        <CloseButton onClose={onClose} label="Close the route details" />
      </header>
      <ol className="lstop-detail-list">
        {lane.stops.map((stop, index) => <li key={index}>
          <span className="lstop-detail-list__node" aria-hidden="true">{defaultIcon(stop.kind ?? "event")}</span>
          <div>
            <b>Stop {index + 1}: {stop.label}</b>{stop.chip && <span className="lstop-chip">{stop.chip}</span>}
            {stop.text && <p>{stop.text}</p>}
          </div>
        </li>)}
      </ol>
      <p className="lstop-route__prize"><span>Prize</span> {lane.prize}</p>
      <footer className="lstop-sheet__foot">
        {onChoose && <button type="button" className="button primary" onClick={onChoose}>Take {lane.name}</button>}
        <button type="button" className="button ghost" onClick={onClose}>Close</button>
      </footer>
    </>}
  </Sheet>;
}

/**
 * The fork: two route cards, side by side on tablet and desktop and stacked on narrow phones. Each shows its stamp,
 * its name, "2 stops", every stop with its chip, and its prize; Choose takes it and Details opens a sheet about every
 * stop. Once a route is `chosen`, its card is marked and the other is dimmed.
 */
export function RouteCards({ lanes, onChoose, chosen, label = "Choose a route", resources }: {
  lanes: readonly RouteLane[]; onChoose: (id: string) => void; chosen?: string | null; label?: string; resources?: RouteResources;
}) {
  const [details, setDetails] = useState<string | null>(null);
  const shown = lanes.find((lane) => lane.id === details) ?? null;
  const stateOf = (lane: RouteLane) => !chosen ? "open" : lane.id === chosen ? "chosen" : "passed";
  return <div className="lstop-routes">
    {lanes.length === 2 && <RouteComparison lanes={lanes} resources={resources} />}
    <ol className="lstop-routes__list" aria-label={label}>
      {lanes.map((lane) => <RouteCard key={lane.id} lane={lane} state={stateOf(lane)} onChoose={() => onChoose(lane.id)} onDetails={() => setDetails(lane.id)} />)}
    </ol>
    <RouteDetailsSheet lane={shown} open={Boolean(shown)} onClose={() => setDetails(null)}
      onChoose={shown && !chosen ? () => { setDetails(null); onChoose(shown.id); } : undefined} />
  </div>;
}

/* ---------------------------------------------------------------- Petty Cash and the merchant */

/** The run's Petty Cash, for the kit row and the merchant's counter. Read as one phrase ("5 Petty Cash"): a label on a
 *  plain span is ignored, so the words are hidden text and the coin, number and word are hidden from screen readers. */
export function CashChip({ amount }: { amount: number }) {
  return <span className="lstop-cash"><span className="sr-only">{cashWords(amount)}</span>
    <span className="lstop-cash__coin" aria-hidden="true">¢</span>
    <b aria-hidden="true">{amount}</b><span className="lstop-cash__word" aria-hidden="true">Petty Cash</span>
  </span>;
}

type MerchantOffer = { label: string; text: string; price: number; affordable: boolean; sold?: boolean };

/** The merchant: offer cards priced in Petty Cash (an offer you cannot afford is shown, and disabled), and Leave. */
export function MerchantPanel({ name, keeper, text, cash, offers, onBuy, onLeave, leaveLabel = "Leave merchant" }: {
  name: string; keeper: string; text: string; cash: number; offers: readonly MerchantOffer[];
  onBuy: (index: number) => void; onLeave: () => void; leaveLabel?: string;
}) {
  const titleId = useId();
  return <section className="lstop-shop" aria-labelledby={titleId}>
    <header className="lstop-shop__head">
      <div>
        <span className="eyebrow">Merchant · {keeper}</span>
        <h2 id={titleId}>{name}</h2>
      </div>
      <CashChip amount={cash} />
    </header>
    <p className="lstop-shop__text">{text}</p>
    <ul className="lstop-shop__offers">
      {offers.map((offer, index) => {
        const short = Math.max(0, offer.price - cash);
        const why = !offer.sold && !offer.affordable ? `Need ${short} more Petty Cash` : null;
        return <li key={index}>
          <button type="button" className={`lstop-offer${offer.sold ? " is-sold" : ""}`} disabled={offer.sold || !offer.affordable} onClick={() => onBuy(index)}>
            <b className="lstop-offer__label">{offer.label}</b>
            <span className="lstop-offer__text">{offer.text}</span>
            <span className="lstop-offer__price">{offer.sold ? "Sold this run" : `Buy · ${cashWords(offer.price)}`}</span>
            {why && <small className="lstop-offer__why">{why}</small>}
          </button>
        </li>;
      })}
    </ul>
    <p className="lstop-shop__text">Unspent Petty Cash stays with you for the next merchant.</p>
    <div className="lstop-actions"><button type="button" className="button ghost" onClick={onLeave}>{leaveLabel}</button></div>
  </section>;
}

/* ---------------------------------------------------------------- the grudge match */

export const GRUDGE_STAKES = "No Merit. Off the clock. A loss costs HP, not the run.";

/**
 * The grudge match's sheet: watch it as a reel (the default, and where focus lands), fight it by hand,
 * or skip it when the stop allows. The stakes line is always shown.
 */
export function GrudgeSheet({ open, title, text, opponentName, stakes = GRUDGE_STAKES, onWatch, onFight, onClose, returnFocus }: {
  open: boolean; title: string; text: string; opponentName: string; stakes?: string; returnFocus?: RefObject<HTMLElement | null>;
  onWatch: () => void; onFight: () => void; onClose: () => void;
}) {
  const titleId = useId();
  const watchRef = useRef<HTMLButtonElement>(null);
  return <Sheet open={open} onClose={onClose} labelledBy={titleId} className="lstop-sheet--grudge" initialFocus={watchRef} returnFocus={returnFocus}>
    <header className="lstop-sheet__head">
      <span className="eyebrow">Grudge match · Off the clock</span>
      <h2 id={titleId}>{title}</h2>
      <CloseButton onClose={onClose} label="Close" />
    </header>
    <p className="lstop-grudge__vs"><span>Facing</span> {opponentName}</p>
    <p className="lstop-sheet__text">{text}</p>
    <p className="lstop-stakes">{stakes}</p>
    <footer className="lstop-sheet__foot lstop-grudge__foot">
      <button ref={watchRef} type="button" className="button primary" onClick={onWatch}>Watch the reel</button>
      <button type="button" className="button ghost" onClick={onFight}>Fight it yourself</button>
    </footer>
  </Sheet>;
}

/** How the grudge match went. A loss is stamped plainly and says what it cost; the run goes on either way. */
export function GrudgeResult({ won, text, onContinue, headingRef, continueLabel = "Carry on" }: {
  won: boolean; text: string; onContinue: () => void; headingRef?: RefObject<HTMLHeadingElement | null>; continueLabel?: string;
}) {
  const titleId = useId();
  return <section className={`lstop-result ${won ? "is-won" : "is-lost"}`} aria-labelledby={titleId}>
    <span className="lstop-result__stamp" aria-hidden="true">{won ? "Settled" : "Bruised"}</span>
    <h2 id={titleId} ref={headingRef} tabIndex={-1}>{won ? "Grudge settled" : "Lost the grudge match"}</h2>
    <p>{text}</p>
    <p className="lstop-result__note">{won ? "Off the clock: no Merit, no Timesheet." : "The run goes on. Off the clock: no Merit, no Timesheet."}</p>
    <div className="lstop-actions"><button type="button" className="button primary" onClick={onContinue}>{continueLabel}</button></div>
  </section>;
}

/* ---------------------------------------------------------------- choices, twists and Cases */

type StopChoice = { label: string; summary: string; disabled?: boolean };

/** A stop that asks for one of a few choices: the Coffee Break, the Infirmary (Rest, Stretch, Tidy), landings, doors. */
export function ChoicePanel({ eyebrow, title, text, choices, onChoose, headingRef }: {
  eyebrow: string; title: string; text: string; choices: readonly StopChoice[]; onChoose: (index: number) => void;
  headingRef?: RefObject<HTMLHeadingElement | null>;
}) {
  const titleId = useId();
  return <section className="lstop-choice" aria-labelledby={titleId}>
    <span className="eyebrow">{eyebrow}</span>
    <h2 id={titleId} ref={headingRef} tabIndex={headingRef ? -1 : undefined}>{title}</h2>
    <p className="lstop-choice__text">{text}</p>
    <ul className="lstop-choice__list">
      {choices.map((choice, index) => <li key={index}>
        <button type="button" className="lstop-choice__option" disabled={choice.disabled} onClick={() => onChoose(index)}>
          <b>{choice.label}</b><span>{choice.summary}</span>
        </button>
      </li>)}
    </ul>
  </section>;
}

/** An elite's twist or a boss's Case, on its stop card: the kind, its name, and what it does. */
export function TwistChip({ name, text, kind }: { name: string; text: string; kind: "twist" | "case" }) {
  return <p className={`lstop-twist is-${kind}`}>
    <span className="lstop-twist__kind">{kind === "case" ? "Case" : "Twist"}</span>
    <b className="lstop-twist__name">{name}</b>
    <span className="lstop-twist__text">{text}</span>
  </p>;
}

/* ---------------------------------------------------------------- the half-floor map pieces */

export type MapState = "done" | "here" | "ahead";
const stateWords: Record<MapState, string> = { done: ", cleared", here: ", you are here", ahead: "" };

/**
 * A half floor's step on the rung strip ("1½"), for the `ol.ladder-rungs` of app/ladder/ladder-map.tsx: it sits between two
 * floors, smaller than a floor's rung. Give that list the class `ladder-rungs--with-halves` so the phone strip makes
 * room for the six half steps.
 */
export function HalfStep({ number, name, state }: { number: string; name: string; state: MapState }) {
  return <li className={`ladder-rung ladder-rung--half is-${state}`} aria-current={state === "here" ? "step" : undefined}>
    <span className="ladder-rung-number">{number}</span><span className="ladder-rung-name">{name.replace(/^The /, "")}</span>
    <span className="sr-only">{state === "done" ? ", cleared" : state === "here" ? ", you are on this half floor" : ""}</span>
  </li>;
}

export type PathStop = { kind: string; label: string; state: MapState; chip?: string };
export type PathLane = { id: string; name: string; stamp: RouteStamp; stops: readonly PathStop[] };

function PathNode({ stop, icon, piece }: { stop: PathStop; icon: (kind: string) => ReactNode; piece?: ReactNode }) {
  return <li className={`lstop-path__stop is-${stop.state} is-${stop.kind}`} aria-current={stop.state === "here" ? "step" : undefined}>
    <span className="lstop-path__node">{icon(stop.kind)}{stop.state === "here" && piece}{stop.state === "done" && <span className="lstop-path__check" aria-hidden="true">✓</span>}</span>
    <span className="lstop-path__label">{stop.label}{stop.chip && <span className="lstop-chip">{stop.chip}</span>}</span>
    <span className="sr-only">{stateWords[stop.state]}</span>
  </li>;
}

/**
 * The half floor as a vertical path: the stops before the fork, the fork with both routes side by side (the chosen
 * one marked, the other dimmed), then the stops after it. `icon` draws a stop's icon (pass app/ladder/ladder-map.tsx's
 * StopIcon to match the floor map); it defaults to this file's own line icons.
 */
export function HalfFloorPath({ number, name, head, lanes, tail, chosen, icon = defaultIcon, piece }: {
  number: string; name: string; head: readonly PathStop[]; lanes: readonly PathLane[]; tail: readonly PathStop[];
  chosen?: string | null; icon?: (kind: string) => ReactNode; piece?: ReactNode;
}) {
  return <section className={`lstop-path${chosen ? " has-chosen" : ""}`} aria-label={`Floor ${number}: ${name}`}>
    <header className="lstop-path__head"><span className="lstop-path__number">{number}</span><b>{name}</b></header>
    <ol className="lstop-path__run" aria-label="Before the fork">{head.map((stop, index) => <PathNode key={index} stop={stop} icon={icon} piece={piece} />)}</ol>
    <div className="lstop-path__fork" role="group" aria-label="The fork">
      {lanes.map((lane) => {
        const state = !chosen ? "open" : lane.id === chosen ? "chosen" : "passed";
        return <div key={lane.id} className={`lstop-path__lane is-${lane.stamp} is-${state}`}>
          <span className="lstop-path__lane-name"><span className="lstop-stamp">{STAMP_WORD[lane.stamp]}</span> {lane.name}<span className="sr-only">{state === "chosen" ? " (your route)" : state === "passed" ? " (not taken)" : ""}</span></span>
          <ol className="lstop-path__run" aria-label={lane.name}>{lane.stops.map((stop, index) => <PathNode key={index} stop={stop} icon={icon} piece={piece} />)}</ol>
        </div>;
      })}
    </div>
    <ol className="lstop-path__run" aria-label="After the fork">{tail.map((stop, index) => <PathNode key={index} stop={stop} icon={icon} piece={piece} />)}</ol>
  </section>;
}
