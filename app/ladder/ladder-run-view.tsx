// The Corporate Ladder's run view (app/ladder/ladder-page.tsx shows it while a run is on or just ended): the floor map,
// the run's kit and the stage, where the stop's choice, a bout's reel and report, auto-continue and the Run Report
// take turns. It files what an auto-battle does (the run, the personnel record, the payroll, the Forge ledger).
import { useEffect, useRef, useState } from "react";
import { careerStore, matchIdFor, type Payroll } from "../career/career";
import { recordPersonnel } from "../career/personnel";
import { recordForgeMatch, type ForgeMatchRecord } from "../forge/forge-ledger-record";
import { readAutoStyle } from "../mat/auto-battle-controls";
import type { AutoContinue } from "../mat/use-auto-continue";
import { saveKey } from "../platform/save-manifest.ts";
import { saveStorage } from "../platform/save-store.ts";
import { autoBattle, takeOverSave, type AutoBout, type Reel } from "./ladder-bout";
import { useChainAfter } from "./ladder-chain-after";
import { fightBoutByHand, takeOverOnMat } from "./ladder-launch";
import { placeLine } from "./ladder-map";
import { liveLine, OrdersLog, StopCard, ChainTicker } from "./ladder-orders-ui";
import { cardName, chooseLane, currentStop, floorsCleared, forkFor, pettyCash, recordBout, rerollsLeft, type FieldBest, type FieldRun } from "./ladder-run";
import { CashChip, RouteCards } from "./ladder-stops-ui";
import { RunKitPanel } from "./run-kit-panel";
import { BY_ID, portrait, shortName, TABLE } from "./ladder-fighters";
import { FloorMap } from "./ladder-floor-map";
import { FiledBoutReport, RunReport, type Report } from "./ladder-reports";
import { StopPanel, type BoutControls } from "./ladder-stop-panel";
import { BoutReel, ChainReel } from "./ladder-reel-slot";

const WATCH_KEY = saveKey("paper-fu-field-test-watch");
const readWatch = () => { try { return saveStorage.getItem(WATCH_KEY) !== "off"; } catch { /* storage blocked or the record unreadable: use the fallback */ return true; } };
const writeWatch = (on: boolean) => { try { saveStorage.setItem(WATCH_KEY, on ? "on" : "off"); } catch { /* a per-browser convenience only */ } };

/** The run's kit. On a phone it folds under one line (HP, rerolls, Spare Uniform, Petty Cash), so the stop's choice
 * keeps the first screen (docs/cleanup/plan.md §2.1 #1). */
function FoldedKit({ run, compact }: { run: FieldRun; compact: boolean }) {
  if (!compact) return <Kit run={run} />;
  const spares = run.spares ?? 0;
  return <details className="field-kit-fold">
    <summary><span>Your kit</span> <small>{run.hp}/{run.maxHp} HP · {rerollsLeft(run)} reroll{rerollsLeft(run) === 1 ? "" : "s"} · {spares} Spare Uniform{spares === 1 ? "" : "s"} · {pettyCash(run)} Petty Cash</small></summary>
    <Kit run={run} />
  </details>;
}

function Kit({ run }: { run: FieldRun }) {
  const forge = run.forge?.specs.length ? [{ term: "Forge Five", text: `Forge Five on this run: ${run.forge.specs.length} (${run.forge.specs.map((spec) => spec.name).join(", ")}), in every bout's Market` }] : [];
  const references = (run.references ?? 0) > 0 ? [{ term: "References", text: `+${run.references} Max HP from fighters who vouched for you` }] : [];
  const cash = [{ term: "Petty Cash", text: <><CashChip amount={pettyCash(run)} /> <small className="field-kit-note">won fights pay it; the half floors' merchants take it</small></> }];
  return <RunKitPanel kit={run} fighterName={BY_ID.get(run.fighterId)?.name ?? ""} portrait={portrait(run.fighterId)} rerolls={rerollsLeft(run)} rerollText="swap all three finds at a stop for new ones" rows={[...cash, ...forge, ...references]} nameOf={cardName} />;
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
    const foughtShare = run.bouts.length ? run.bouts.filter((bout) => !bout.auto).length / run.bouts.length : 0;
    setCommendation(careerStore.get().status === "career" ? careerStore.recordFieldTestRun({ runId: run.id, floorsCleared: floorsCleared(run), passed, firstPassWithFighter, foughtShare, timesheetSource: run.orders ? "auto-continue" : "ladder-auto" }) : null);
    save({ ...run, commended: true });
  }, [run.id, run.status]); // eslint-disable-line react-hooks/exhaustive-deps
  return [commendation, setCommendation] as const;
}

export function RunView({ run, best, compact, chain, save, freshRun }: {
  run: FieldRun; best: FieldBest; compact: boolean; chain: AutoContinue;
  save: (next: FieldRun | null) => void; freshRun: (fighterId: string) => FieldRun;
}) {
  const [report, setReport] = useState<Report | null>(null);
  const [reel, setReel] = useState<Reel | null>(null);
  const [watch, setWatch] = useState(readWatch);
  const [battling, setBattling] = useState(false);
  const [autoError, setAutoError] = useState(false);
  /** Where the bout in the reel was fought ("The Toner Annex, Floor 2½"): the run has moved on by the time it plays. */
  const [reelPlace, setReelPlace] = useState("");
  /** The grudge match's sheet, open on arriving at a rival stop (keyed by run and stop, so it opens once per stop). */
  const [grudgeClosed, setGrudgeClosed] = useState<string | null>(null);
  const [commendation, setCommendation] = useCommendation(run, best, save);
  const stop = currentStop(run);
  const after = useChainAfter(chain.beginWith, () => setReport(null));
  const stageRef = useStageFocus(run, chain.running, report);
  const boutHeading = useRef<HTMLHeadingElement>(null);
  /** The bout in the reel, filed when the reel closes, or never if the player takes over from it. */
  const inReel = useRef<{ bout: AutoBout; file: () => void } | null>(null);
  /** The reel closed and filed its bout: the hand-back waits for the page to show the filed run, because each save
   * names the run on screen (a second save in the same tick would be refused as stale). */
  const [handBackDue, setHandBackDue] = useState(false);

  // Run it back: after a run on orders, the same fighter straight onto orders again, while the Timesheet has room.
  const runItBack = run.status !== "active" && run.orderLog?.length && chain.handFloor >= 1 && !careerStore.timesheet()?.full
    ? () => { setCommendation(null); chain.runItBack(freshRun(run.fighterId)); }
    : null;
  const fightYourself = () => fightBoutByHand(run, TABLE(run));
  const auto = () => {
    if (battling || !stop) return;
    setBattling(true);
    // Let the "battling" stamp paint before the engine runs the bout.
    window.setTimeout(() => {
      try {
        // Your agent is your own Auto style (the one the mat's Auto plays), on its Ladder habits.
        const bout = autoBattle(run, { table: TABLE(run), style: readAutoStyle(careerStore.get().state?.profileId ?? "").id, names: shortName });
        // A grudge match plays as a reel by default ("Watch the reel"), whatever the Watch switch says.
        const watched = watch || stop.kind === "rival";
        setReelPlace(placeLine(run));
        // A watched bout is filed when its reel closes: until then the player may take it over (docs/auto-play.md §4).
        if (watched) { inReel.current = { bout, file: () => fileBout(bout, true) }; setReel(bout.reel); } else fileBout(bout, false);
        setAutoError(false);
      } catch (error) { console.error("Corporate Ladder auto-battle", error); setAutoError(true); }
      finally { setBattling(false); }
    }, 60);
  };
  /** File an auto-battled bout: the run moves on, the bout counts for the fighter, and the payroll lands with the story. */
  const fileBout = (bout: AutoBout, watched: boolean) => {
    // A grudge match is off the clock: no Merit, never charged to the Timesheet, and no Forge ledger line.
    const rival = stop?.kind === "rival";
    const next = recordBout(run, { stop: run.stop, won: bout.won, hpAfter: bout.hpAfter, opponentHpAfter: bout.opponentHpAfter, opponentId: bout.setup.opponentId, auto: true });
    const finished = bout.session.save();
    const game = bout.session.game;
    recordPersonnel({ id: `${matchIdFor(bout.session.setup)}:${finished.decisions.length}`, saved: finished, events: game.events, winner: game.winner, rounds: game.round, seat: 0, at: new Date().toISOString() });
    const payroll = !rival && bout.receipt && careerStore.get().status === "career" ? careerStore.fileResult(bout.receipt, "ladder-auto") : null;
    // Your agent's use of the Forge Five counts in the Forge's ledger, as auto-battles.
    const forge: ForgeMatchRecord = rival ? { lines: [], awarded: [] } : recordForgeMatch(bout.session, { auto: true });
    save(next);
    const outcome = next.status === "won" ? "over" : next.status === "lost" ? "lost" : bout.won ? "advanced" : "spare";
    if (after.filed(next, outcome, watched)) return;
    setReport({ session: bout.session, watched, won: bout.won, hpAfter: rival ? next.hp : bout.hpAfter, rounds: bout.rounds, rival, opponentId: bout.setup.opponentId, payroll, forge, outcome });
  };
  /** The reel closed (its finish, Skip or Escape): the bout files now and the run carries on. */
  const reelClosed = () => {
    const pending = inReel.current;
    inReel.current = null;
    try { pending?.file(); } catch (error) { console.error("Corporate Ladder auto-battle", error); setAutoError(true); }
    setReel(null);
    setHandBackDue(true);
  };
  useEffect(() => {
    if (!handBackDue) return;
    setHandBackDue(false);
    after.handBack();
  }, [handBackDue, run]); // eslint-disable-line react-hooks/exhaustive-deps
  /** Take over from the beat on screen: nothing is filed here; the mat files the bout into the run when it ends. */
  const takeOver = (eventIndex: number) => {
    const pending = inReel.current;
    if (!pending) return;
    inReel.current = null;
    takeOverOnMat(run, takeOverSave(pending.bout, eventIndex), TABLE(run));
  };

  const fork = stop?.kind === "fork" ? forkFor(run) : null;
  const grudgeKey = `${run.id}:${run.stop}`;
  const controls: BoutControls = {
    chain, after, battling, autoError, watch, boutHeading,
    onWatch: (on) => { setWatch(on); writeWatch(on); }, onAuto: auto, onFightYourself: fightYourself,
    grudgeOpen: grudgeClosed !== grudgeKey, onGrudgeClosed: () => setGrudgeClosed(grudgeKey),
  };
  const halted = chain.stop && chain.stop !== "run-over" && run.status === "active" && !report;

  return <div className="field-board">
    <FloorMap run={run} compact={compact} />
    <FoldedKit run={run} compact={compact} />
    <section ref={stageRef} className="field-stage paper-stack" aria-live={chain.running ? "off" : "polite"}>
      {chain.running && <ChainTicker entries={run.orderLog ?? []} view={chain.view} handBack={chain.handBack} onStop={chain.stopNow} onHandBack={chain.toggleHandBack} focusRef={chain.ticker} />}
      {/* While a Watch reel plays its bout, the bout's line waits for the reel to finish (no spoiler). */}
      <p className="sr-only" aria-live="polite">{chain.running && !chain.reel ? liveLine(run.orderLog?.at(-1)) : ""}</p>
      {halted && <StopCard reason={chain.stop!} headingRef={chain.stopHeading} onResume={chain.resume} onUnpaid={chain.keepGoingUnpaid} onDismiss={chain.dismiss}>
        {chain.stop === "fork" && fork ? <RouteCards lanes={fork.lanes} onChoose={(lane) => save(chooseLane(run, lane as "a" | "b"))} label="Pick the route yourself" /> : null}
      </StopCard>}
      {halted && <OrdersLog entries={run.orderLog ?? []} limit={5} label="Last steps on orders" />}
      {chain.failed && <p className="field-auto-error" role="alert">Auto-continue could not finish that step. Nothing more was filed: try again, or take it from here.</p>}
      <ChainReel run={run} chain={chain} />
      {reel && <BoutReel run={run} reel={reel} place={reelPlace} chain={chain} after={after} onClose={reelClosed} onTakeOver={takeOver} />}
      {report && !reel && run.status === "active" && !chain.running && <button type="button" className="button primary field-chain-from-report" onClick={() => { setReport(null); chain.beginWith(run); }}>Auto-continue from here <span aria-hidden="true">⇥</span></button>}
      {report && !reel && <FiledBoutReport report={report} onContinue={() => setReport(null)} />}
      {!report && run.status !== "active" && <RunReport compact={compact} run={run} best={best} commendation={commendation} onNew={() => { setCommendation(null); save(null); }} onRunItBack={runItBack} />}
      {!report && !reel && !chain.running && run.status === "active" && stop && <StopPanel run={run} stop={stop} compact={compact} save={save} controls={controls} />}
    </section>
    {run.status === "active" && !report && !reel && !chain.running && <AbandonButton onAbandon={() => save(null)} />}
  </div>;
}
