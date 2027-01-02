// "While you were out" and "Before you go" (docs/proposals/progression-plan.md §3.2, milestone M6). Mounted once by the
// app shell, lazily, so nothing here delays the first paint. On Story pages the slip goes into the board's own slot
// instead of the lane under the header, and folds into a chip in the dock (app/career/away-slot.tsx).
//
// On open and on every return to the tab, whole hours away become Paid Time Off and sparring reports (app/career/away.ts). The
// reports are played off the main thread, a few workers at once on a phone with cores to spare, and the slip under the
// header fills in report by report (progress is a polite live region). The moment the last report is played the sheet
// is filed: its Merit is paid before anything is shown, so a sheet the player ignores loses nothing. The slip opens
// the sheet: a headline, the totals, the best two or three moments, and every report in an expandable list, each one
// watchable in the bout reel. Collect puts the slip away. "Before you go" (the Field Agent menu, or the sheet's link)
// picks the fighter who trains. Native <dialog>s: focus stays inside, Escape closes, focus returns where it was.
import { Component, lazy, Suspense, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactElement, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { closeModal, openModal } from "../ui/modal-dialog";
import { useAwaySlot } from "./away-slot";
import { accrueNow, collectAwaySlip, drilledFighter, fileSheetReports, markHere, readAwayRecord, setDrill, sheetToPlay, AWAY_RULES, type AwaySlip } from "./away.ts";
import { awayClock, browserAwayDeps, awayActive } from "./away-browser";
import { summariseSheet } from "./away-summary.ts";
import type { ReportFacts, ReportSpec } from "./away-sim.ts";
import type { SavedSession } from "../mat/engine-session.ts";
import { BEFORE_YOU_GO_EVENT } from "./away-events";
import { careerStore, economy } from "./career";
import { useCareer } from "./use-career";
import { RewardAmounts } from "./reward-amounts";
import { catalogCardName, fighterPortrait, fighterShortName, ownedFighters } from "../play/fighter-roster";
import { reportSeed } from "../../engine/economy/away.mjs";
import { TimesheetGauge } from "./timesheet-meter";
import { offlineShareWords, paidTimeOffWords } from "./timesheet-words";
import { sourceShareWords } from "./clearance-words";
import { saveStorage } from "../platform/save-store.ts";
import "../mat/auto-finished.css";
import "./away-lane.css";
import { softFailure } from "../platform/soft-failure.ts";
import { readAutoStyle, writeAutoStyle } from "../mat/auto-battle-controls";
import { formatAmount } from "../ui/amount.ts";

const AutoReel = lazy(() => import("../mat/auto-reel"));
const AutoStyleSheet = lazy(() => import("../mat/auto-battle-ui").then(({ AutoStyleSheet }) => ({ default: AutoStyleSheet })));

const PRESENT_EVERY_MS = 60_000;
const OFFLINE_RULE = economy.timesheetRules?.sources.offline;
/** What sparring may pay a day: the offline source's dayMerit, else its dayShare of the allowance. */
const OFFLINE_SHARE = OFFLINE_RULE?.dayMerit ?? Math.floor((economy.timesheetRules?.dailyMerit ?? 0) * (OFFLINE_RULE?.dayShare ?? 0));
const names = { fighter: fighterShortName, card: (id: string) => catalogCardName(id) ?? "a card" };

/** Workers to play a sheet with: one per spare core, at most four, at least one. */
const workerCount = () => Math.max(1, Math.min(4, (typeof navigator !== "undefined" ? navigator.hardwareConcurrency || 2 : 2) - 1));
const newWorker = () => new Worker(new URL("../mat/bout.worker.ts", import.meta.url), { type: "module" });

/**
 * Play `specs` across a few workers. `onReport` hears each one as it finishes. Resolves with every report played
 * (a report the engine could not finish is left out); `cancel` stops them all.
 */
function playInWorkers(specs: ReportSpec[], onReport: (facts: ReportFacts) => void) {
  const count = Math.min(workerCount(), specs.length);
  const shares = Array.from({ length: count }, (_, index) => specs.filter((_, at) => at % count === index));
  const workers: Worker[] = [];
  const played: ReportFacts[] = [];
  const done = Promise.all(shares.filter((share) => share.length).map((share) => new Promise<void>((resolve, reject) => {
    const worker = newWorker();
    workers.push(worker);
    worker.onmessage = (event: MessageEvent<{ type: string; facts?: ReportFacts }>) => {
      if (event.data.type === "report" && event.data.facts) { played.push(event.data.facts); onReport(event.data.facts); }
      if (event.data.type === "done") { worker.terminate(); resolve(); }
    };
    worker.onerror = () => { worker.terminate(); reject(new Error("worker failed")); };
    worker.postMessage({ job: "away", specs: share });
  }))).then(() => played);
  return { done, cancel: () => workers.forEach((worker) => worker.terminate()) };
}

/** One report played again for the bout reel ("Watch"), in a worker of its own. */
function replayInWorker(spec: ReportSpec): Promise<SavedSession | null> {
  return new Promise((resolve) => {
    const worker = newWorker();
    worker.onmessage = (event: MessageEvent<{ type: string; saved?: SavedSession }>) => {
      if (event.data.type === "report") resolve(event.data.saved ?? null);
      if (event.data.type === "done" || event.data.type === "skipped") { worker.terminate(); resolve(null); }
    };
    worker.onerror = () => { worker.terminate(); resolve(null); };
    worker.postMessage({ job: "away", specs: [spec], saved: true });
  });
}

/** A report's spec from a filed slip, to play it again: the same seed, so the same bout. */
const specFromSlip = (slip: AwaySlip, report: ReportFacts): ReportSpec => ({
  n: report.n, seed: reportSeed(slip.id, report.n), fighterId: slip.fighterId, opponentId: report.opponentId, style: slip.style, edition: slip.edition, difficulty: AWAY_RULES.difficulty,
});

/** A native modal that closes on Escape and hands focus back to whatever opened it. */
function Sheet({ open, onClose, labelledBy, className, children }: { open: boolean; onClose: () => void; labelledBy: string; className: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const returnTo = useRef<HTMLElement | null>(null);
  const shown = useRef(false);
  // Opens and closes before paint, the way every dialog does (app/ui/modal-dialog.ts useModalDialog).
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (open && !shown.current) {
      shown.current = true;
      returnTo.current = document.activeElement as HTMLElement | null;
      openModal(dialog);
      dialog?.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    } else if (!open && shown.current) {
      shown.current = false;
      closeModal(dialog);
      // Back where the sheet was opened from; if that control has gone (the ID card closed behind it), to the
      // Field Agent badge that opens the card.
      const from = returnTo.current;
      const back = from && from !== document.body && from.isConnected ? from : document.querySelector<HTMLElement>(".agent-badge");
      back?.focus?.();
    }
  }, [open]);
  // The browser may close a modal itself (a second Escape with no click between): keep the state in step. Only this
  // dialog's own events count: the bout reel opened inside it sends its cancel and close through here too.
  return <dialog ref={ref} className={`away-sheet ${className}`} aria-labelledby={labelledBy}
    onCancel={(event) => { if (event.target !== event.currentTarget) return; event.preventDefault(); onClose(); }}
    onClose={(event) => { if (event.target === event.currentTarget && shown.current) onClose(); }}
    onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    {/* Closed, the sheet renders nothing inside: the shell mounts it on every page, and its status lines ("Selected …")
        were in every page's accessibility tree, the Story board's included (A11Y-D27). */}
    {open && <div className="away-sheet__paper">{children}</div>}
  </dialog>;
}

/** "Before you go": who trains while you are away. */
function BeforeYouGo({ open, onClose }: { open: boolean; onClose: () => void }) {
  const titleId = useId();
  const player = useCareer().state?.profileId ?? "";
  const roster = useMemo(() => (open ? ownedFighters() : []), [open]);
  const [chosen, setChosen] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [style, setStyle] = useState(() => readAutoStyle(player));
  const [styleOpen, setStyleOpen] = useState(false);
  const styleButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    setChosen(readAwayRecord(saveStorage).drill);
    setStyle(readAutoStyle(player));
    setQuery("");
  }, [open, player]);
  const pto = careerStore.paidTimeOff();
  // Who "Last fighter played" means right now, so the player knows who will train.
  const fallback = useMemo(() => (open ? drilledFighter({ ...readAwayRecord(saveStorage), drill: null }, browserAwayDeps()) : null), [open]);
  const shown = roster.filter((id) => fighterShortName(id).toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  const closeStyles = () => { setStyleOpen(false); requestAnimationFrame(() => styleButton.current?.focus()); };
  const save = () => { setDrill(chosen, { storage: saveStorage }); onClose(); };
  return <Sheet open={open} onClose={onClose} labelledBy={titleId} className="away-sheet--drill">
    <span className="away-tape" aria-hidden="true">Training</span>
    <span className="eyebrow">Before you go</span>
    <h2 id={titleId} tabIndex={-1} data-autofocus="">Who trains while you're out?</h2>
    <p className="away-note">One report per hour away, up to {AWAY_RULES.maxReports}. <b>Only Merit.</b></p>
    <details className="away-details"><summary>How reports pay</summary><p className="away-note">Reports pay up to {OFFLINE_SHARE} Merit per day from the Timesheet’s offline share. You can keep playing the fighter you send to train.</p></details>
    <div className="away-style"><p className="away-note">Auto style <b>{style.name}</b></p><button type="button" className="auto-cancel" ref={styleButton} onClick={() => setStyleOpen(true)}>Change style</button></div>
    {pto && <p className="away-note away-note--pto">{paidTimeOffWords(pto)}</p>}
    {roster.length > 3 && <label className="away-fighter-search">Find a fighter<input type="search" value={query} onChange={(event) => setQuery(event.target.value)} /></label>}
    {query && !shown.length && <p className="away-note" role="status">No fighters match this search.</p>}
    <ul className="away-drill" role="list">
      <li><button type="button" aria-pressed={chosen === null} className={chosen === null ? "is-chosen" : undefined} onClick={() => setChosen(null)}>
        <span className="away-drill__any" aria-hidden="true">↺</span><b>Last fighter played</b>{fallback && <small>{fighterShortName(fallback)}</small>}
      </button></li>
      {shown.map((id) => <li key={id}><button type="button" aria-pressed={chosen === id} className={chosen === id ? "is-chosen" : undefined} onClick={() => setChosen(id)}>
        <img src={fighterPortrait(id)} alt="" loading="lazy" /><b>{fighterShortName(id)}</b>
      </button></li>)}
    </ul>
    <footer className="away-drill-save">
      <p className="away-note" role="status">Selected <b>{chosen ? fighterShortName(chosen) : "Last fighter played"}</b></p>
      <div className="away-actions"><button type="button" className="auto-start" onClick={save}>Save sparring</button><button type="button" className="auto-cancel" onClick={onClose}>Cancel</button></div>
    </footer>
    {styleOpen && <Suspense fallback={null}><AutoStyleSheet open purpose="drill" initial={style.id} variant="phone" onClose={closeStyles} onStart={(id) => {
      writeAutoStyle(player, id);
      setStyle(readAutoStyle(player));
      closeStyles();
    }} /></Suspense>}
  </Sheet>;
}

/** Replays a report from the slip in the worker; closing the reel returns focus to the button that opened it. */
function useReportReplay(slip: AwaySlip) {
  const [watching, setWatching] = useState<{ saved: SavedSession; decisive: boolean } | null>(null);
  const [loading, setLoading] = useState<string | null>(null);
  const [replayError, setReplayError] = useState(false);
  const watchedFrom = useRef<HTMLElement | null>(null);
  const closeReel = () => { setWatching(null); requestAnimationFrame(() => watchedFrom.current?.focus()); };
  const byN = new Map(slip.reports.map((report) => [report.n, report]));
  const watch = (n: number, decisive: boolean) => {
    const report = byN.get(n);
    if (!report || loading !== null) return;
    watchedFrom.current = document.activeElement as HTMLElement | null;
    setReplayError(false);
    setLoading(`${n}-${decisive}`);
    void replayInWorker(specFromSlip(slip, report)).then((saved) => {
      setLoading(null);
      if (saved) setWatching({ saved, decisive });
      else setReplayError(true);
    });
  };
  return { watching, loading, replayError, watch, closeReel };
}

/** The whole sheet: headline, totals, Timesheet and PTO, best moments, every report. */
function WhileYouWereOut({ slip, open, onClose, onCollect, onDrill }: { slip: AwaySlip; open: boolean; onClose: () => void; onCollect: () => void; onDrill: () => void }) {
  const titleId = useId();
  const { state } = useCareer();
  const counted = state?.receipts.find((receipt) => receipt.matchId === `away:${slip.id}`)?.counted;
  const summary = useMemo(() => summariseSheet({ fighterName: fighterShortName(slip.fighterId), reports: slip.reports, merit: slip.merit, paid: slip.paid, names }), [slip]);
  const { watching, loading, replayError, watch, closeReel } = useReportReplay(slip);
  const status = careerStore.timesheet("offline");
  const pto = careerStore.paidTimeOff();
  const watchButton = (n: number, decisive = false) => {
    const busy = loading === `${n}-${decisive}`;
    return <button type="button" className="away-watch" onClick={() => watch(n, decisive)} aria-label={decisive ? `Jump to decisive moment in report ${n}` : `Watch full replay of report ${n}`} aria-busy={busy} disabled={loading !== null}>
      {busy ? "Loading…" : decisive ? "Decisive moment" : "Full replay"}
    </button>;
  };
  return <Sheet open={open} onClose={onClose} labelledBy={titleId} className="away-sheet--slip">
    <span className="away-tape" aria-hidden="true">Sparring</span>
    <span className="eyebrow">While you were out</span>
    <h2 id={titleId} tabIndex={-1} data-autofocus="">{summary.headline}</h2>
    <dl className="away-totals">
      <div><dt>Bouts</dt><dd>{summary.played}</dd></div>
      <div><dt>Won</dt><dd>{summary.wins}</dd></div>
      <div><dt>Lost</dt><dd>{summary.losses}</dd></div>
    </dl>
    <div>
      <RewardAmounts merit={summary.merit} counted={counted} />
      <small className="away-note">Merit already credited.</small>
    </div>
    <p className="away-note">{offlineShareWords({ share: OFFLINE_SHARE, short: slip.short })} {sourceShareWords("offline")}</p>
    {status && <TimesheetGauge status={status} />}
    {pto && <p className="away-note away-note--pto">{paidTimeOffWords(pto)}</p>}
    {summary.moments.length > 0 && <section className="away-moments" aria-labelledby={`${titleId}-best`}>
      <h3 id={`${titleId}-best`}>Best moments</h3>
      <ol>{summary.moments.map((moment) => <li key={moment.n}><span><b>Report {moment.n}.</b> {moment.text}</span><div className="away-moment-actions">{watchButton(moment.n, true)}{watchButton(moment.n)}</div></li>)}</ol>
    </section>}
    <details className="away-reports">
      <summary>All {summary.played} reports</summary>
      <ol>{summary.lines.map((line) => <li key={line.n} className={line.won ? "is-won" : "is-lost"}>
        <span className="away-reports__n">{line.n}</span>
        <span className="away-reports__text"><b>{line.won ? "Won" : "Lost"}</b> {line.text}</span>
        <span className="away-reports__merit">{line.merit ? `+${line.merit}` : "—"}</span>
        {watchButton(line.n)}
      </li>)}</ol>
    </details>
    {replayError && <p className="away-note" role="status">This report’s replay could not open.</p>}
    <div className="away-actions">
      <button type="button" className="auto-start" onClick={onCollect}>File report</button>
      <button type="button" className="auto-cancel" onClick={onDrill}>Before you go…</button>
    </div>
    {watching && <Suspense fallback={null}><AutoReel saved={watching.saved} decisive={watching.decisive} finishLabel="Back to the report" onClose={closeReel} /></Suspense>}
  </Sheet>;
}

type Progress = { played: number; total: number; fighterId: string };

/** A fault in the lane (a damaged save, a missing fighter) hides the lane; it never takes the page down with it. */
class LaneGuard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? null : this.props.children; }
}

export default function AwayLaneGuarded(props: { quiet?: boolean; docked?: boolean }): ReactElement | null {
  return <LaneGuard><AwayLane {...props} /></LaneGuard>;
}

/**
 * The away clock: the player is back after the first paint (and whenever the tab is shown again), present while it is
 * on screen, and the Before-you-go sheet opens on its event. Stops any sheet still playing when the lane goes.
 */
function useAwayClock(back: () => void, openDrill: () => void, playing: RefObject<{ cancel: () => void } | null>) {
  useEffect(() => {
    // After the first paint: the shell loads this lane lazily, and the clock work waits for an idle moment too.
    const idle = "requestIdleCallback" in window;
    const handle = idle ? window.requestIdleCallback(back, { timeout: 1500 }) : window.setTimeout(back, 200);
    // Time on screen is never time away, whatever the career is doing (Open Dojo included), so switching back to My
    // Collection never turns hours spent here into reports.
    const here = () => markHere({ storage: saveStorage, now: awayClock });
    const onVisibility = () => (document.visibilityState === "visible" ? back() : here());
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") here(); }, PRESENT_EVERY_MS);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", here);
    window.addEventListener(BEFORE_YOU_GO_EVENT, openDrill);
    return () => {
      if (idle) window.cancelIdleCallback(handle); else window.clearTimeout(handle);
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", here);
      window.removeEventListener(BEFORE_YOU_GO_EVENT, openDrill);
      playing.current?.cancel();
    };
  }, [back, openDrill, playing]);
}

type SheetSummary = NonNullable<ReturnType<typeof summariseSheet>>;

/** The lane under the header: reports coming in, then the filed slip with Open and Collect. */
function AwaySlipLane({ progress, slip, summary, announce, onOpen, onCollect }: { progress: Progress | null; slip: AwaySlip | null; summary: SheetSummary | null; announce: boolean; onOpen: () => void; onCollect: () => void }) {
  const titleId = useId();
  return <div className="auto-finished-lane away-lane">
    <section className="auto-finished auto-finished--page away-slip" role="region" aria-labelledby={titleId} data-state={progress ? "playing" : "ready"}>
      <span className="auto-finished-tape" aria-hidden="true">Sparring</span>
      <span className="eyebrow">While you were out</span>
      {progress ? <>
        <h2 id={titleId}>Sparring reports are coming in</h2>
        <div className="away-progress" role="progressbar" aria-label="Sparring reports played" aria-valuemin={0} aria-valuemax={progress.total} aria-valuenow={progress.played}>
          <span style={{ inlineSize: `${Math.round((progress.played / Math.max(1, progress.total)) * 100)}%` }} />
        </div>
      </> : summary && <>
        <h2 id={titleId}>{summary.headline}</h2>
        <p className="away-slip__totals"><b>{summary.wins}</b> won · <b>{summary.losses}</b> lost · <b>{summary.merit}</b> Merit already credited</p>
      </>}
      {announce && <SlipStatus words={slipWords(progress, summary)} />}
      {!progress && slip && <div className="auto-finished-actions">
        <button type="button" className="auto-start" onClick={onOpen}>Open the sheet</button>
        <button type="button" className="auto-cancel" onClick={onCollect}>File report</button>
      </div>}
      {/* The folded slip, shown only in a dock's folded slot (app/career/away-slot.tsx). */}
      {!progress && slip && summary && <div className="away-chip">
        <button type="button" className="away-chip__open" onClick={onOpen}>{fighterShortName(slip.fighterId)} sparred {summary.wins + summary.losses}</button>
        <button type="button" className="away-chip__file" aria-label={`File ${fighterShortName(slip.fighterId)}'s sparring report`} onClick={onCollect}>File</button>
      </div>}
    </section>
  </div>;
}

/** What the slip says to a screen reader: the reports coming in, then the filed sheet. */
function slipWords(progress: Progress | null, summary: SheetSummary | null): string {
  if (progress) return `${fighterShortName(progress.fighterId)} is sparring: report ${Math.min(progress.played + 1, progress.total)} of ${progress.total}`;
  return summary ? `${summary.headline} ${formatAmount(summary.merit)} Merit filed.` : "";
}

const SlipStatus = ({ words }: { words: string }) => <p className="sr-only" role="status" aria-live="polite">{words}</p>;

/**
 * `docked` (Story pages): the slip goes into the slot the page offers (app/career/away-slot.tsx), or nowhere. Its status
 * stays here, outside the portal, so moving from the board to the dock does not announce it again.
 */
function DockedLane({ lane, words }: { lane: ReactElement | null; words: string }) {
  const slot = useAwaySlot();
  return lane && slot ? <>{createPortal(lane, slot)}<SlipStatus words={words} /></> : null;
}

/** The lane under the header, and the two sheets. `quiet` (on the mat): reports still play and file, but the slip
 * waits for another page, so nothing covers a match. */
function AwayLane({ quiet = false, docked = false }: { quiet?: boolean; docked?: boolean }): ReactElement | null {
  const [slip, setSlip] = useState<AwaySlip | null>(() => readAwayRecord(saveStorage).slip as AwaySlip | null);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [drillOpen, setDrillOpen] = useState(false);
  const playing = useRef<{ cancel: () => void } | null>(null);
  const openDrill = useCallback(() => setDrillOpen(true), []);

  const playWaiting = useCallback(() => {
    if (playing.current || !awayActive()) return;
    const deps = browserAwayDeps();
    const next = sheetToPlay(deps);
    if (!next) return;
    const started = performance.now();
    setProgress({ played: 0, total: next.specs.length, fighterId: next.sheet.fighterId });
    const run = playInWorkers(next.specs, () => setProgress((current) => current && { ...current, played: current.played + 1 }));
    playing.current = run;
    void run.done.then((reports) => {
      const filed = fileSheetReports(next.sheet, reports, deps);
      // How long the sheet took, from the first report to filed: read by the performance check (docs/offline-play.md).
      document.documentElement.dataset.awaySheetMs = String(Math.round(performance.now() - started));
      setSlip(filed);
    }).catch((error) => { softFailure("away-sheet-worker", error); run.cancel(); /* a worker failed: the sheet waits and is played again next time */ })
      .finally(() => { playing.current = null; setProgress(null); });
  }, []);

  const back = useCallback(() => {
    if (!awayActive()) return;
    const deps = browserAwayDeps();
    accrueNow(deps);
    markHere(deps);
    playWaiting();
  }, [playWaiting]);

  useAwayClock(back, openDrill, playing);

  const collect = () => { collectAwaySlip({ storage: saveStorage }); setSheetOpen(false); setSlip(null); };
  const summary = useMemo(() => slip && summariseSheet({ fighterName: fighterShortName(slip.fighterId), reports: slip.reports, merit: slip.merit, paid: slip.paid, names }), [slip]);

  const lane = !quiet && (progress || (slip && summary)) ? <AwaySlipLane progress={progress} slip={slip} summary={summary} announce={!docked} onOpen={() => setSheetOpen(true)} onCollect={collect} /> : null;
  return <>
    {docked ? <DockedLane lane={lane} words={slipWords(progress, summary)} /> : lane}
    {slip && <WhileYouWereOut slip={slip} open={sheetOpen} onClose={() => setSheetOpen(false)} onCollect={collect} onDrill={() => { setSheetOpen(false); setDrillOpen(true); }} />}
    <BeforeYouGo open={drillOpen} onClose={() => setDrillOpen(false)} />
  </>;
}
