// The Corporate Ladder's run view (app/ladder/ladder-page.tsx shows it while a run is on or just ended): the floor map,
// the run's kit and the stage, where the stop's choice, a bout's reel and report, auto-continue and the Run Report
// take turns. While auto-continue runs the board stays live on screen and the stage becomes its split pane and control
// bar (ladder-chain-split.tsx). What an auto-battle files is app/ladder/ladder-auto-battle.ts.
import { Suspense, useEffect, useRef, useState, type RefObject } from "react";
import { careerStore, type Payroll } from "../career/career";
import type { AutoContinue } from "../mat/use-auto-continue";
import { saveKey } from "../platform/save-manifest.ts";
import { saveStorage } from "../platform/save-store.ts";
import { useAutoBattle } from "./ladder-auto-battle";
import { useChainAfter } from "./ladder-chain-after";
import { fightBoutByHand, ladderBoutPaused, resumeLadderBout } from "./ladder-launch";
import { liveLine, OrdersLog, StopCard } from "./ladder-orders-ui";
import { directLadderChoice, cardName, chooseLane, currentStop, floorsCleared, forkFor, isFight, pettyCash, rerollsLeft, type FieldBest, type FieldRun } from "./ladder-run";
import { CashChip, RouteCards } from "./ladder-stops-ui";
import { RunKitPanel } from "./run-kit-panel";
import { BY_ID, portrait, TABLE } from "./ladder-fighters";
import { FloorMap } from "./ladder-floor-map";
import { FloorPlate } from "./ladder-floor-plate";
import type { Report } from "./ladder-reports";
import { LadderObjectiveAwards } from "./ladder-objective-preview";
import { StopPanel, type BoutControls } from "./ladder-stop-panel";
import { FieldOffers, isOfferKind, offersHandedBack } from "./field-offers";
import { BoutReel } from "./ladder-reel-slot";
import { ChainSplit } from "./ladder-chain-split";
import { floorCopy } from "./ladder-floor-copy";
import { useReports } from "./ladder-reports-slot";

const WATCH_KEY = saveKey("paper-fu-field-test-watch");
const readWatch = () => { try { return saveStorage.getItem(WATCH_KEY) !== "off"; } catch { /* storage blocked or the record unreadable: use the fallback */ return true; } };
const writeWatch = (on: boolean) => { try { saveStorage.setItem(WATCH_KEY, on ? "on" : "off"); } catch { /* a per-browser convenience only */ } };

/** The run's kit. On a phone it folds under one line (HP, rerolls, Spare Uniform, Per Diem), so the stop's choice
 * keeps the first screen (docs/cleanup/plan.md §2.1 #1). */
function FoldedKit({ run, compact }: { run: FieldRun; compact: boolean }) {
  if (!compact) return <Kit run={run} />;
  const spares = run.spares ?? 0;
  return <details className="field-kit-fold">
    <summary><span>Your kit</span> <small>{run.hp}/{run.maxHp} HP · {rerollsLeft(run)} reroll{rerollsLeft(run) === 1 ? "" : "s"} · {spares} Spare Uniform{spares === 1 ? "" : "s"} · {pettyCash(run)} Per Diem</small></summary>
    <Kit run={run} />
  </details>;
}

function Kit({ run }: { run: FieldRun }) {
  const forge = run.forge?.specs.length ? [{ term: "Forge Five", text: `Forge Five on this run: ${run.forge.specs.length} (${run.forge.specs.map((spec) => spec.name).join(", ")}), in every bout's Market` }] : [];
  const references = (run.references ?? 0) > 0 ? [{ term: "References", text: `+${run.references} Max HP from fighters who vouched for you` }] : [];
  const cash = [{ term: "Per Diem", text: <><CashChip amount={pettyCash(run)} /> <small className="field-kit-note">won fights pay it; the half floors' merchants take it</small></> }];
  return <><RunKitPanel kit={run} fighterName={BY_ID.get(run.fighterId)?.name ?? ""} portrait={portrait(run.fighterId)} rerolls={rerollsLeft(run)} rerollText="swap all three finds at a stop for new ones" rows={[...cash, ...forge, ...references]} nameOf={cardName} />
    <details className="field-briefing-compact"><summary>First day rules</summary><p>{floorCopy(0)?.briefing}</p></details>
  </>;
}

/** Abandoning takes two presses; moving focus away disarms it. */
function AbandonButton({ onAbandon }: { onAbandon: () => void }) {
  const [abandoning, setAbandoning] = useState(false);
  return <button type="button" className="button ghost field-abandon" onClick={() => { if (abandoning) { setAbandoning(false); onAbandon(); } else setAbandoning(true); }} onBlur={() => setAbandoning(false)}>{abandoning ? "Press again to abandon the run" : "Abandon run"}</button>;
}

/** Focus follows the run: after each step taken by hand, and after a bout report is closed, onto the stage's heading. */
function useStageFocus(run: FieldRun, chainRunning: boolean, report: Report | null) {
  const stageRef = useRef<HTMLElement>(null);
  // After each step taken by hand, focus moves to the new stop's heading, so a keyboard or screen reader user lands
  // on what just came up (never while auto-continue plays, and never on the first paint).
  const lastStop = useRef<string | null>(null);
  const focusStageHeading = () => window.requestAnimationFrame(() => {
    const heading = stageRef.current?.querySelector<HTMLElement>("h2");
    if (!heading) return;
    if (!heading.hasAttribute("tabindex")) heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
    heading.scrollIntoView({ block: "nearest" });
  });
  useEffect(() => {
    const key = `${run.id}:${run.stop}:${run.status}`;
    const moved = lastStop.current !== null && key !== lastStop.current;
    lastStop.current = key;
    // A grudge match opens its own sheet, which takes focus itself.
    if (!moved || chainRunning || report || currentStop(run)?.kind === "rival") return;
    const frame = focusStageHeading();
    return () => window.cancelAnimationFrame(frame);
  }, [run.id, run.stop, run.status]); // eslint-disable-line react-hooks/exhaustive-deps
  // Continue on a bout report removes the button that had focus: focus goes on to the stop (or the run report) it
  // reveals, not back to the page body (mobile audit ladder-4).
  const hadReport = useRef(false);
  useEffect(() => {
    if (report) { hadReport.current = true; return; }
    if (!hadReport.current) return;
    hadReport.current = false;
    const frame = focusStageHeading();
    return () => window.cancelAnimationFrame(frame);
  }, [report]); // eslint-disable-line react-hooks/exhaustive-deps
  return stageRef;
}

/**
 * A "Your call" stop's offers sit in the stop card under its heading; when the card opens, it scrolls to the top of the
 * screen (clear of the shell's bar: the root's scroll-padding), so the whole pick is in view without a scroll. Instant,
 * never smooth, so reduced motion has nothing to remove.
 */
function useYourCallInView(open: boolean, heading: RefObject<HTMLHeadingElement | null>, at: string) {
  useEffect(() => {
    if (!open) return;
    // After the frame that lays the card out (the chain's split pane gives way to it in this same commit). The heading
    // takes its focus here, unscrolled, so the stop card's own focus a moment later finds it focused and moves nothing.
    const frame = window.requestAnimationFrame(() => {
      heading.current?.focus({ preventScroll: true });
      heading.current?.closest(".chain-stop")?.scrollIntoView({ block: "start" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [open, at]); // eslint-disable-line react-hooks/exhaustive-deps
}

/**
 * The card auto-continue hands the run back with, holding the choice itself when it can: the route cards at a fork, the
 * offers at a "Your call" stop or a rare find (right under its heading, in view as it opens), and before a bout, the
 * bout by hand in one tap (a floor boss: docs/decisions/ladder-big-moments.md).
 */
function HandBackCard({ run, chain, compact, save, onFightYourself }: { run: FieldRun; chain: AutoContinue; compact: boolean; save: (next: FieldRun) => void; onFightYourself: () => void }) {
  const stop = currentStop(run);
  const boutAhead = isFight(stop?.kind) && !ladderBoutPaused(run);
  const fork = chain.stop === "fork" && stop?.kind === "fork" ? forkFor(run) : null;
  const offersAsked = offersHandedBack(chain.stop, stop?.kind);
  useYourCallInView(offersAsked, chain.stopHeading, `${run.id}:${run.stop}`);
  return <StopCard reason={chain.stop!} headingRef={chain.stopHeading} onResume={chain.resume} onUnpaid={chain.keepGoingUnpaid} onDismiss={chain.dismiss} onFightYourself={boutAhead ? onFightYourself : undefined}>
    {fork ? <RouteCards lanes={fork.lanes} label="Pick the route yourself"
      resources={{ hp: run.hp, maxHp: run.maxHp, pettyCash: pettyCash(run) }}
      onChoose={(lane) => save(directLadderChoice(run, chooseLane(run, lane as "a" | "b")))} />
      : offersAsked && isOfferKind(stop?.kind) ? <FieldOffers key={`${run.id}:${run.stop}`} run={run} kind={stop.kind} compact={compact} fanned={compact} titled={false} onSave={save} /> : null}
  </StopCard>;
}

/** A finished run files its commendation once, whether it ended here or on the mat. */
function useCommendation(run: FieldRun, best: FieldBest, save: (next: FieldRun | null) => void) {
  const [commendation, setCommendation] = useState<Payroll | null>(null);
  // The ref keeps a re-run of the effect (React's development double-run) from replacing the slip with "already paid".
  const commendedRun = useRef<string | null>(null);
  useEffect(() => {
    if (run.status === "active" || run.commended || commendedRun.current === run.id) return;
    commendedRun.current = run.id;
    const passed = run.status === "won";
    const firstPassWithFighter = passed && best.byFighter[run.fighterId]?.passed === 1;
    const share = (count: (bout: FieldRun["bouts"][number]) => boolean) => (run.bouts.length ? run.bouts.filter(count).length / run.bouts.length : 0);
    const [foughtShare, watchedShare] = [share((bout) => !bout.auto), share((bout) => Boolean(bout.auto && bout.watched))];
    // The watched bouts' share of their reels' 1x length, on average: the commendation counts their part by it.
    const watched = run.bouts.filter((bout) => bout.auto && bout.watched);
    const watchedPace = watched.length ? watched.reduce((sum, bout) => sum + (bout.pace ?? 1), 0) / watched.length : 1;
    setCommendation(careerStore.get().status === "career" ? careerStore.recordFieldTestRun({ runId: run.id, floorsCleared: floorsCleared(run), passed, firstPassWithFighter, foughtShare, watchedShare, watchedPace, timesheetSource: run.orders ? "auto-continue" : "ladder-auto" }) : null);
    save({ ...run, commended: true });
  }, [run.id, run.status]); // eslint-disable-line react-hooks/exhaustive-deps
  return [commendation, setCommendation] as const;
}

export function RunView({ run, best, compact, chain, save, freshRun }: {
  run: FieldRun; best: FieldBest; compact: boolean; chain: AutoContinue;
  save: (next: FieldRun | null) => void; freshRun: (fighterId: string) => FieldRun;
}) {
  const { FiledBoutReport, RunReport } = useReports();
  const [report, setReport] = useState<Report | null>(null);
  const [watch, setWatch] = useState(readWatch);
  /** The grudge match's sheet, open on arriving at a rival stop (keyed by run and stop, so it opens once per stop). */
  const [grudgeClosed, setGrudgeClosed] = useState<string | null>(null);
  const [commendation, setCommendation] = useCommendation(run, best, save);
  const stop = currentStop(run);
  const after = useChainAfter(chain.beginWith, () => setReport(null));
  const stageRef = useStageFocus(run, chain.running, report);
  const boutHeading = useRef<HTMLHeadingElement>(null);

  // Run it back: after a run on orders, the same fighter straight onto orders again, while the Timesheet has room.
  const runItBack = run.status !== "active" && run.orderLog?.length && chain.handFloor >= 1 && !careerStore.timesheet("auto-continue")?.full
    ? () => { setCommendation(null); chain.runItBack(freshRun(run.fighterId)); }
    : null;
  const fightYourself = () => fightBoutByHand(run, TABLE(run));
  const { reel, reelPlace, battling, autoError, auto, reelClosed, reelSkip, reelPace, reelPlayed, reelBeat, reelStamp, reelPayoff, takeOver } = useAutoBattle({ run, watch, after, save, setReport });

  const grudgeKey = `${run.id}:${run.stop}`;
  const controls: BoutControls = {
    chain, after, battling, autoError, watch, boutHeading,
    onWatch: (on) => { setWatch(on); writeWatch(on); }, onAuto: auto, onFightYourself: fightYourself,
    onResume: isFight(stop?.kind) && ladderBoutPaused(run) ? () => resumeLadderBout(run) : undefined,
    grudgeOpen: grudgeClosed !== grudgeKey, onGrudgeClosed: () => setGrudgeClosed(grudgeKey),
  };
  const halted = chain.stop && chain.stop !== "run-over" && run.status === "active" && !report;

  return <div className={`field-board${chain.running ? " is-chain-split" : ""}`}>
    <FloorMap run={run} compact={compact} running={chain.running} />
    <FloorPlate run={run} />
    <FoldedKit run={run} compact={compact} />
    <section ref={stageRef} className="field-stage paper-stack" aria-live={chain.running ? "off" : "polite"}>
      {/* While Standing Orders play, the stage is the split's pane and control bar, under the board (ladder-chain-split.tsx). */}
      {chain.running && <ChainSplit run={run} chain={chain} />}
      {/* While a Watch reel plays its bout, the bout's line waits for the reel to finish (no spoiler). */}
      <p className="sr-only" aria-live="polite">{chain.running && !chain.reel ? liveLine(run.orderLog?.at(-1)) : ""}</p>
      {halted && <HandBackCard run={run} chain={chain} compact={compact} save={save} onFightYourself={fightYourself} />}
      {halted && <OrdersLog entries={run.orderLog ?? []} limit={5} label="Last steps on orders" />}
      {chain.failed && <p className="field-auto-error" role="alert">Auto-continue could not finish that step. Nothing more was filed: try again, or take it from here.</p>}
      {/* The stage speaks its stop; the reel inside it says its bout once through its own line, never every HP tick
          and damage pop the stage's region would otherwise read (A11Y-D26). */}
      {reel && <div aria-live="off"><BoutReel run={run} reel={reel} place={reelPlace} chain={chain} after={after} onClose={reelClosed} onSkip={reelSkip} onPace={reelPace} onWatched={reelPlayed} onBeat={reelBeat} onTakeOver={takeOver} merit={reelStamp} payoff={reelPayoff} /></div>}
      {report && !reel && run.status === "active" && !chain.running && <button type="button" className="button primary field-chain-from-report" onClick={() => { setReport(null); chain.beginWith(run); }}>Auto-continue from here <span aria-hidden="true">⇥</span></button>}
      {/* A finished run shows its awards under Run details (ladder-reports.tsx), beside the Merit they count in. */}
      {!reel && !chain.running && run.status === "active" && <LadderObjectiveAwards run={run} />}
      <Suspense fallback={<p className="mat-loading paper-stack" role="status">Opening the report…</p>}>
        {report && !reel && <FiledBoutReport report={report} onContinue={() => setReport(null)} />}
        {!report && run.status !== "active" && <RunReport compact={compact} run={run} best={best} commendation={commendation} onNew={() => { setCommendation(null); save(null); }} onRunItBack={runItBack} />}
      </Suspense>
      {!report && !reel && !chain.running && run.status === "active" && stop && <StopPanel run={run} stop={stop} compact={compact} save={save} controls={controls} />}
    </section>
    {run.status === "active" && !report && !reel && !chain.running && <AbandonButton onAbandon={() => save(null)} />}
  </div>;
}
