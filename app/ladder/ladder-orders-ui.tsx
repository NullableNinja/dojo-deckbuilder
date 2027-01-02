// Auto-continue on the Corporate Ladder, on screen (docs/proposals/progression-plan.md §3.3, M4 and M5): the Standing
// Orders sheet, the running chain's panel (Brief view: one line per step), the stop card it hands the run back with,
// the ticker the bout reel carries in Watch view, and the orders' lines in the Run Report. Presentation only: every
// choice is made by app/ladder/ladder-orders.ts, every step by app/mat/auto-continue.ts.
// The ticker is the seam for the floating bout reel (task #98): it needs only the log, the view and the two callbacks,
// so a reel that floats across pages can host it as the Ladder's reel does.
import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from "react";
import { autoStyles } from "../mat/auto-styles";
import { careerStore } from "../career/career";
import { useModalDialog } from "../ui/modal-dialog";
import { CampaignControlStatus } from "../ui/campaign-control-status.tsx";
import { askStopKind, AUTO_CONTINUE, logStopLabel, nextOrderCheckpoint, offersHandedBackAt, PRESETS, presetIntact, STOP_WORDS, stopLine, stopOn, withPreset, type OrderLogEntry, type OrdersView, type StandingOrders, type StopReason } from "./ladder-orders";
import { chainTally } from "../mat/auto-continue";
import { FLOORS, type FieldRun } from "./ladder-run";
import { TimesheetGauge } from "../career/timesheet-meter";
import { FinishPromptsOption } from "./ladder-finish-it";
import "./ladder-orders.css";
import { formatAmount } from "../ui/amount.ts";

/** "Floors 1-3" or "Floor 1", or none yet. */
const floorsWords = (handFloor: number) => handFloor <= 0 ? "no floors yet" : handFloor === 1 ? "Floor 1" : `Floors 1-${Math.min(handFloor, FLOORS.length)}`;
export const handFloorNote = (name: string, handFloor: number) => handFloor >= FLOORS.length
  ? `${name} can auto-continue on every floor.`
  : `${name} can auto-continue on ${floorsWords(handFloor)}: the floors reached in a run fought at least half by hand.`;

/** The Standing Orders sheet: how to fight, what to do at each stop, when to stop, and how to watch. Escape closes it. */
export function OrdersSheet({ open, orders, view, run, fighterName, handFloor, onStart, onClose }: {
  open: boolean; orders: StandingOrders; view: OrdersView; run: FieldRun | null; fighterName: string; handFloor: number;
  onStart: (orders: StandingOrders, view: OrdersView) => void; onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [draft, setDraft] = useState(orders);
  const [pickedView, setPickedView] = useState(view);
  useModalDialog(ref, open);
  useEffect(() => { if (open) { setDraft(orders); setPickedView(view); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const status = open ? careerStore.timesheet("auto-continue") : null;
  const choose = (row: string, option: string) => setDraft((current) => ({ ...current, choices: { ...current.choices, [row]: option } }));
  const toggle = (row: string, on: boolean) => setDraft((current) => ({ ...current, stops: { ...current.stops, [row]: on } }));
  const manual = [...AUTO_CONTINUE.orders.filter((row) => draft.choices[row.id] === "ask").map((row) => row.label),
    ...AUTO_CONTINUE.stops.filter((row) => stopOn(draft, row.id)).map((row) => row.label)];
  const disabledHandoffs = AUTO_CONTINUE.stops.filter((row) => !stopOn(draft, row.id)).map((row) => row.label);
  const checkpoint = open && run?.status === "active" ? nextOrderCheckpoint(run, draft, { handFloor, timesheetFull: status?.full ?? false, unpaid: false, ack: run.stop }) : null;
  return <dialog ref={ref} className="orders-sheet" aria-labelledby={titleId} onCancel={(event) => { event.preventDefault(); onClose(); }} onClose={() => { if (open) onClose(); }} onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <form className="orders-sheet__paper" onSubmit={(event) => { event.preventDefault(); onStart(draft, pickedView); }}>
      <header className="orders-sheet__head">
        <span className="eyebrow">Auto-continue · Corporate Ladder</span>
        <h2 id={titleId}>Standing Orders</h2>
        <p>These orders control the run until a handoff checked below. {handFloorNote(fighterName, handFloor)}</p>
        {status && <TimesheetGauge status={status} />}
      </header>
      <PresetPicker orders={draft} onPick={(id) => setDraft((current) => withPreset(current, id))} />
      <fieldset className="orders-row">
        <legend>Bout, elite, boss: fight on Auto in my style</legend>
        <div className="orders-options">{autoStyles().map((style) => <label key={style.id} className="orders-option">
          <input type="radio" name="orders-style" value={style.id} checked={draft.style === style.id} onChange={() => setDraft((current) => ({ ...current, style: style.id }))} />
          <span><b>{style.name}</b><small>{style.line}</small></span>
        </label>)}</div>
      </fieldset>
      {AUTO_CONTINUE.orders.map((row) => <fieldset className="orders-row" key={row.id}>
        <legend>{row.label}</legend>
        <div className="orders-options">{row.options.map((option) => <label key={option.id} className="orders-option">
          <input type="radio" name={`orders-${row.id}`} value={option.id} checked={draft.choices[row.id] === option.id} onChange={() => choose(row.id, option.id)} />
          <span>{option.label}</span>
        </label>)}</div>
      </fieldset>)}
      {/* Plan 3 gives the Infirmary its own row; the fixed line stays for data that has none. */}
      {AUTO_CONTINUE.infirmary && !AUTO_CONTINUE.orders.some((row) => row.id === "infirmary") && <p className="orders-fixed"><b>Infirmary:</b> {AUTO_CONTINUE.infirmary}.</p>}
      <fieldset className="orders-row">
        <legend>Stop and hand it back when</legend>
        <ul className="orders-always">{AUTO_CONTINUE.fixedStops.map((line) => <li key={line}>{line} <small>(always)</small></li>)}</ul>
        <DecideAllSwitch on={Boolean(draft.decideAll)} onToggle={(on) => setDraft((current) => ({ ...current, decideAll: on }))} />
        <div className="orders-options">{AUTO_CONTINUE.stops.map((row) => <StopToggle key={row.id} row={row} line={stopLine(draft)} on={Boolean(draft.stops[row.id])} decided={Boolean(draft.decideAll)} onToggle={(on) => toggle(row.id, on)} />)}</div>
      </fieldset>
      <fieldset className="orders-row">
        <legend>While it plays</legend>
        <div className="orders-options orders-options--two">
          <label className="orders-option"><input type="radio" name="orders-view" checked={pickedView === "watch"} onChange={() => setPickedView("watch")} /><span><b>Watch</b><small>Each bout plays in the reel at 2×, one line per choice.</small></span></label>
          <label className="orders-option"><input type="radio" name="orders-view" checked={pickedView === "brief"} onChange={() => setPickedView("brief")} /><span><b>Brief</b><small>One line per bout and choice, no reel.</small></span></label>
        </div>
        <FinishPromptsOption />
      </fieldset>
      <footer className="orders-sheet__foot">
        {checkpoint && <p className="orders-fixed" role="status">
          {checkpoint.reason ? <><b>Next handoff</b> · {checkpoint.where} · {STOP_WORDS[checkpoint.reason].title}</> : <><b>Next bout on Auto</b> · {checkpoint.where}. The next handoff depends on this bout.</>}
        </p>}
        <details className="orders-handoff-preview"><summary>What can stop this run?</summary>
          <p>The first matching checkpoint hands the run back to you.</p>
          <ul>{[...AUTO_CONTINUE.fixedStops, ...manual].map((item) => <li key={item}>{item}</li>)}</ul>
          {disabledHandoffs.length > 0 && <p><b>Optional handoffs off</b> · {disabledHandoffs.join(", ")}</p>}
        </details>
        <button type="submit" className="button primary">Start auto-continue <span aria-hidden="true">→</span></button>
        <button type="button" className="button ghost" onClick={onClose}>Cancel</button>
      </footer>
    </form>
  </dialog>;
}

/**
 * One optional handoff in the sheet: a checkbox, or for a "Your call" stop (a row with `askAt`, "Ask me on boons") a
 * switch, drawn as a track whose knob shows On or Off, so a player who wants pure Auto sees at a glance that it is off.
 */
function StopToggle({ row, line, on, decided, onToggle }: { row: (typeof AUTO_CONTINUE.stops)[number]; line: number; on: boolean; decided: boolean; onToggle: (on: boolean) => void }) {
  const isSwitch = row.askAt !== undefined;
  // While the orders decide everything, a stop's own setting is kept for later but has no say.
  return <label className={`orders-option${isSwitch ? " orders-option--switch" : ""}`}>
    <input type="checkbox" role={isSwitch ? "switch" : undefined} checked={on} disabled={decided} onChange={(event) => onToggle(event.target.checked)} />
    <span>{row.label}{row.id === "hp-line" ? ` (${Math.round(line * 100)}%)` : ""}</span>
    {isSwitch && <><span className="sr-only">{on ? "On" : "Off"}</span><span className="orders-switch-track" aria-hidden="true"><i /></span></>}
  </label>;
}

/**
 * Careful, Steady or Push (content/field-test.json autoContinue.presets): a ready-made set of the handoffs below and the
 * HP line they stop at. Picking one switches those stops; switching a stop by hand afterwards keeps the preset's HP line
 * and says the set is edited. Only where auto-continue stops changes, never pay or how it plays.
 */
function PresetPicker({ orders, onPick }: { orders: StandingOrders; onPick: (id: string) => void }) {
  const intact = presetIntact(orders);
  return <fieldset className="orders-row">
    <legend>How often it hands back</legend>
    <div className="orders-options">{PRESETS.list.map((preset) => <label key={preset.id} className="orders-option">
      <input type="radio" name="orders-preset" value={preset.id} checked={orders.preset === preset.id} onChange={() => onPick(preset.id)} />
      <span><b>{preset.label}{orders.preset === preset.id && !intact ? " (edited)" : ""}</b><small>{preset.line}</small></span>
    </label>)}</div>
  </fieldset>;
}

/**
 * "Let orders decide everything" (owner-path pass #1): off by default, so the run's big moments (a floor boss, a rare
 * find) come back to the player; on, no optional stop hands the run back, for fully hands-off play.
 */
function DecideAllSwitch({ on, onToggle }: { on: boolean; onToggle: (on: boolean) => void }) {
  const words = AUTO_CONTINUE.decideAll;
  return <label className="orders-option orders-option--switch orders-decide-all">
    <input type="checkbox" role="switch" checked={on} onChange={(event) => onToggle(event.target.checked)} />
    <span><b>{words.label}</b><small>{words.text}</small></span>
    <span className="sr-only">{on ? "On" : "Off"}</span><span className="orders-switch-track" aria-hidden="true"><i /></span>
  </label>;
}

/** One line of the log: the stop number, what was done, and a bout's Merit. */
function LogLine({ entry }: { entry: OrderLogEntry }) {
  const pay = entry.kind !== "fight" ? null : entry.unpaid ? "unpaid" : entry.merit === null || entry.merit === undefined ? null : `+${formatAmount(entry.merit)} Merit`;
  return <li className={`orders-log__line is-${entry.kind}${entry.kind === "fight" ? (entry.won ? " is-won" : " is-lost") : ""}`}>
    <span className="orders-log__stop">{logStopLabel(entry)}</span><span>{entry.text}</span>{pay && <small className="orders-log__pay">{pay}</small>}
  </li>;
}

/** The latest lines of the orders log, newest last. */
export function OrdersLog({ entries, limit = 8, label = "Auto-continue log" }: { entries: readonly OrderLogEntry[]; limit?: number; label?: string }) {
  if (!entries.length) return null;
  return <ol className="orders-log" aria-label={label}>{entries.slice(-limit).map((entry, index) => <LogLine key={`${entry.stop}-${entries.length - limit + index}`} entry={entry} />)}</ol>;
}

/** What is said to a screen reader as each step lands (polite: it never interrupts). */
export const liveLine = (entry: OrderLogEntry | undefined) => entry ? `${logStopLabel(entry)}: ${entry.text}${entry.kind === "fight" && entry.unpaid ? " Unpaid." : entry.kind === "fight" && typeof entry.merit === "number" ? ` ${formatAmount(entry.merit)} Merit.` : ""}` : "";

/**
 * Stop reasons that wait for a choice made by hand (auto-continue picks up again once it is made): no Auto-continue
 * button. A "Your call" stop is one: pressing Auto-continue never passes it (engine/ladder/orders.mjs decide).
 */
const ASKS: ReadonlySet<StopReason> = new Set<StopReason>(["run-over", "new-ground", "timesheet-full", "ask", "fork"]);
const waitsForHand = (reason: StopReason) => ASKS.has(reason) || askStopKind(reason) !== null;

/**
 * Why the chain stopped, with what to do next. Its heading takes focus when it appears (Stop moves focus here).
 * `children`: the choice itself, when the card can hold it (the route cards at a fork, a boon's offers at "Ask me on
 * boons" or a rare find). `onFightYourself`: the bout ahead, by hand, in one tap (a bout handed back, a floor boss's among them).
 */
export function StopCard({ reason, why, headingRef, onResume, onUnpaid, onDismiss, onFightYourself, children }: {
  reason: StopReason; why: string; headingRef: RefObject<HTMLHeadingElement | null>; onResume: () => void; onUnpaid: () => void; onDismiss: () => void;
  onFightYourself?: () => void; children?: ReactNode;
}) {
  const words = STOP_WORDS[reason] ?? STOP_WORDS.you;
  const whyId = useId();
  const canResume = !waitsForHand(reason);
  const yourCall = offersHandedBackAt(reason) !== null;
  return <section className={`chain-stop is-${reason}`} aria-labelledby="chain-stop-title">
    <span className="chain-stop__stamp" aria-hidden="true">Handed back</span>
    {/* The one line of why it stopped, over the heading (a "Your call" pick stays right under it) and read with the heading when focus lands there. */}
    <p className="chain-stop__why" id={whyId}>{why}</p>
    <h2 id="chain-stop-title" ref={headingRef} tabIndex={-1} aria-describedby={whyId}>{words.title}</h2>
    {/* A "Your call" stop's pick sits right under the heading that takes focus, in thumb reach; other choices follow the words. */}
    {children && yourCall && <div className="chain-stop__choice chain-stop__choice--first">{children}</div>}
    <CampaignControlStatus owner="player" next={words.text} />
    {children && !yourCall && <div className="chain-stop__choice">{children}</div>}
    <div className="chain-stop__actions">
      {reason === "timesheet-full" && <button type="button" className="button primary" onClick={onUnpaid}>Keep going unpaid</button>}
      {onFightYourself && <button type="button" className="button primary" onClick={onFightYourself}>Fight it yourself</button>}
      {canResume && <button type="button" className={`button ${onFightYourself ? "ghost" : "primary"}`} onClick={onResume}>Auto-continue</button>}
      <button type="button" className="button ghost" onClick={onDismiss}>{reason === "timesheet-full" ? "Keep it for later" : "Take it from here"}</button>
    </div>
  </section>;
}

/** The run's Merit from orders as one total, so a single bout's small number never reads as the whole story. */
export function runMeritLine(run: FieldRun) {
  const tally = chainTally(run);
  const unpaid = tally.unpaid ? ` ${tally.unpaid} bout${tally.unpaid === 1 ? "" : "s"} played unpaid.` : "";
  return `+${formatAmount(tally.merit)} Merit this run.${unpaid}`;
}

/** The orders' part of the Run Report: what auto-continue played, the run's Merit as one total, and every line. */
export function OrdersTally({ run }: { run: FieldRun }) {
  const tally = chainTally(run);
  if (!run.orderLog?.length) return null;
  return <section className="orders-tally" aria-labelledby="orders-tally-title">
    <h3 id="orders-tally-title">On Standing Orders</h3>
    <p>{tally.bouts} bout{tally.bouts === 1 ? "" : "s"} on Auto ({tally.won} won) and {tally.choices} choice{tally.choices === 1 ? "" : "s"}. <b>{runMeritLine(run)}</b></p>
    <details><summary>Every step on orders</summary><OrdersLog entries={run.orderLog} limit={run.orderLog.length} label="Every step on orders" /></details>
  </section>;
}
