// The Corporate Ladder's reports, shown in the run view's stage (app/ladder/ladder-run-view.tsx): an auto-battled
// bout's result, a grudge match's short result, and the Run Report when a run ends.
import { useEffect, useMemo, useRef, useState, type SyntheticEvent } from "react";
import config from "../../content/field-test.json";
import { matchIdFor, type Payroll } from "../career/career";
import { PayrollReceipt } from "../career/career-payroll";
import { useCareer } from "../career/use-career";
import { cardMotionDisabled } from "../cards/card-motion";
import type { ForgeMatchRecord } from "../forge/forge-ledger-record";
import type { EngineSession } from "../mat/engine-session";
import { koStory } from "../replay/ko-story.ts";
import { MatchResult } from "../result/match-result";
import { LeadOn } from "../result/result-primary";
import { ModeButton } from "../play/mode-link";
import { CampaignCelebration } from "../ui/campaign-celebration";
import { endingFor, errandOutcome, floorsCleared, FLOORS, halfFloorFor, stopsFor, twistFor, type FieldBest, type FieldRun } from "./ladder-run";
import { GrudgeResult } from "./ladder-stops-ui";
import { OrdersTally } from "./ladder-orders-ui";
import { ReferencesNote } from "./ladder-references";
import { shortName } from "./ladder-fighters";
import { seedFromText } from "./run-seeds";
import { RunBadge } from "./ladder-floor-ui";
import { filedMeritStamp, reelStampChanged } from "./ladder-merit-stamp";
import { runMeritFiled } from "./ladder-run-merit";
import { FloorMap } from "./ladder-floor-map";
import { LadderObjectiveAwards } from "./ladder-objective-preview";
import { formatAmount } from "../ui/amount.ts";

/** An auto-battled bout, filed: its finished session (the result page reads the match from it), pay and what comes next.
 *  A grudge match (Ladder v2, off the clock) keeps its own short result: who won, the rounds and the HP left. */
export type Report = { session: EngineSession; watched: boolean; won: boolean; hpAfter: number; rounds: number; rival: boolean; opponentId: string; payroll: Payroll | null; forge: ForgeMatchRecord; outcome: "advanced" | "spare" | "over" | "lost"; /** The reel's "+N Merit" stamp, if it showed one. */ promised?: number | null };

/** A grudge match's result (Ladder v2): off the clock, so no payroll and no result page; its heading takes focus. */
function GrudgeReport({ report, onContinue }: { report: Report; onContinue: () => void }) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  // The result replaces the bout: bring its heading into view and focus, so it starts where you are looking.
  useEffect(() => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.motion === "reduced";
    headingRef.current?.scrollIntoView({ block: "start", behavior: still ? "auto" : "smooth" });
    headingRef.current?.focus({ preventScroll: true });
  }, []);
  return <GrudgeResult won={report.won} headingRef={headingRef} onContinue={onContinue}
    text={report.won ? `${shortName(report.opponentId)} is down in ${report.rounds} rounds. You have ${report.hpAfter} HP left.` : `${shortName(report.opponentId)} wins this one in round ${report.rounds}. You limp on with ${report.hpAfter} HP.`} />;
}

/**
 * An auto-battled bout's result: the same result page as a bout fought on the mat (app/result/match-result.tsx), with the
 * Auto tape on the fighter, the Incident Report and the payroll as sheets, and one way on, back to the run. The K.O.
 * beat plays unless the bout reel already showed the ending (docs/design/result-page/plan.md M7).
 */
function BoutReport({ report, onContinue }: { report: Report; onContinue: () => void }) {
  const { session, outcome } = report;
  const saved = useMemo(() => session.save(), [session]);
  const story = useMemo(() => koStory(session.game), [session]);
  const next = outcome === "spare" ? "Change into the Spare Uniform" : outcome === "over" || outcome === "lost" ? "See the run report" : "Back to the run";
  const merit = filedMeritStamp(report.payroll);
  const changed = reelStampChanged(report.promised, merit);
  return <MatchResult game={session.game} session={session} human={0} saved={saved} filed={{ resultId: matchIdFor(session.setup), payroll: report.payroll, forge: report.forge }}
    story={story} matchId={matchIdFor(session.setup)} banterMode="match" personnelId="" reportable reviewable={false} autoPlayed
    arrivedFinished={report.watched} still={cardMotionDisabled()} verdict={<>{merit !== null && <p className="ladder-merit-stamp"><b>+{formatAmount(merit)}</b> Merit<span className="sr-only"> filed for this bout</span></p>}{changed && <p className="ladder-merit-changed">{changed}</p>}<LeadOn label={next} onPress={onContinue} /></>}
    onRematch={onContinue} onExit={onContinue} />;
}

/** A filed bout's report: the grudge match's short result, or the full result page. */
export function FiledBoutReport({ report, onContinue }: { report: Report; onContinue: () => void }) {
  return report.rival ? <GrudgeReport report={report} onContinue={onContinue} /> : <BoutReport report={report} onContinue={onContinue} />;
}

/** The Run Report's errand words, by what the run record shows (app/ladder/ladder-run.ts errandOutcome). */
const ERRAND_WORDS: Record<string, string | null> = {
  paid: "ran an errand, and it paid off",
  open: "ran an errand that never paid off",
  waiting: "ran an errand, still waiting on its payoff",
  declined: "turned an errand down",
  unknown: null,
};

type LayoutData = { id: string; lanes: { id: string; name: string }[] };
const LAYOUTS = (config.halfFloorShape as unknown as { layouts: LayoutData[] }).layouts;

/**
 * The Run Report's own lines: the day's Building Notice, one line per half floor reached (the route taken, the errand
 * picked up, the grudge match's result), and every twist and Case beaten. Read from the run record only.
 */
function RunLines({ run }: { run: FieldRun }) {
  const stops = stopsFor(run);
  const won = (at: number) => run.bouts.some((bout) => bout.stop === at && bout.won);
  const halves = [...new Set(stops.flatMap((stop, at) => stop.segment === "half" && at <= run.stop ? [stop.half!] : []))];
  const halfLines = halves.map((half) => {
    const first = stops.findIndex((stop) => stop.half === half && stop.segment === "half");
    const info = halfFloorFor(run, first);
    const lane = run.lanes?.[half];
    const route = lane ? LAYOUTS.find((layout) => layout.id === run.layouts?.[half])?.lanes.find((item) => item.id === lane)?.name : undefined;
    const taken = stops.map((stop, at) => ({ stop, at })).filter(({ stop }) => stop.half === half && stop.segment === "half" && (!stop.lane || stop.lane === lane) && stop.kind !== "fork");
    const errandAt = taken.find(({ stop }) => stop.deck === "errand");
    const errand = errandAt ? ERRAND_WORDS[errandOutcome(run, errandAt.at) ?? "unknown"] : null;
    const grudge = taken.find(({ stop }) => stop.kind === "rival");
    const grudgeWords = grudge && run.bouts.some((bout) => bout.stop === grudge.at) ? (won(grudge.at) ? "settled the grudge" : "lost the grudge match") : null;
    const parts = [route ? `took ${route}` : "never reached the fork", errand, grudgeWords].filter(Boolean);
    return <li key={half}><b>Floor {info?.number}, {info?.name}:</b> {parts.join("; ")}.</li>;
  });
  const beaten = stops.flatMap((stop, at) => (stop.kind === "elite" || stop.kind === "boss") && won(at) ? [twistFor(run, at)].filter((twist): twist is NonNullable<typeof twist> => Boolean(twist)) : []);
  if (!run.buildingNotice && !halfLines.length && !beaten.length) return null;
  return <section className="field-run-lines" aria-labelledby="field-run-lines-title">
    <h3 id="field-run-lines-title">The climb</h3>
    <ul>
      {run.buildingNotice && <li><b>Building Notice:</b> {run.buildingNotice.line}</li>}
      {halfLines}
      {beaten.length > 0 && <li><b>Beaten:</b> {beaten.map((twist) => `${twist.name} (${twist.kind === "case" ? "Case" : "twist"})`).join(", ")}.</li>}
    </ul>
  </section>;
}

/** Run details opened: bring them to the top of the screen (on a phone they open below the fold), at once under reduced motion. */
function showDetails(event: SyntheticEvent<HTMLDetailsElement>) {
  if (event.target === event.currentTarget && event.currentTarget.open) event.currentTarget.scrollIntoView({ block: "start", behavior: cardMotionDisabled() ? "auto" : "smooth" });
}

/**
 * A finished run's headline (owner-path pass #3: the run end is one screen, not a long page): the stamp, the four
 * Merit the run filed (the career's own receipts, ladder-run-merit.ts), the figures and the two ways on. Everything
 * else (the ending, the climb, the orders' tally, the commendation's slip, the references, Personnel Files) waits
 * under "Run details".
 */
export function RunReport({ run, best, commendation, onNew, onRunItBack, compact }: { run: FieldRun; best: FieldBest; commendation: Payroll | null; onNew: () => void; onRunItBack: (() => void) | null; compact: boolean }) {
  const career = useCareer();
  const won = run.status === "won";
  const wins = run.bouts.filter((bout) => bout.won).length;
  const record = best.byFighter[run.fighterId];
  const stops = stopsFor(run);
  const endedOn = halfFloorFor(run, Math.min(run.stop, stops.length - 1))?.name ?? FLOORS[stops[run.stop]?.floor ?? 0].name;
  const merit = career.status === "career" ? runMeritFiled(run, career.state?.receipts) : null;
  const [mapOpen, setMapOpen] = useState(false);
  return <div className={`field-end ${won ? "is-won" : "is-lost"}`}>
    {won && <CampaignCelebration seed={seedFromText(run.id)} />}
    {won ? <RunBadge id="hired-stamp" /> : <span className="field-stamp">Failed</span>}
    <h2>{won ? "You made it to the top of the Corporate Ladder." : `The run ends on ${endedOn}.`}</h2>
    {merit !== null
      ? <p className="field-end-merit"><b>+{formatAmount(merit)}</b> Merit filed this run</p>
      : <p className="field-pay-note">Guest result saved on this device. Career Merit requires a Field Agent profile.</p>}
    <dl className="field-end-stats">
      <div><dt>Floors cleared</dt><dd>{floorsCleared(run)}/{FLOORS.length}</dd></div>
      <div><dt>Bouts won</dt><dd>{wins}</dd></div>
      <div><dt>Finds taken</dt><dd>{run.picks.length}</dd></div>
      {record && <div><dt>{shortName(run.fighterId)}'s best</dt><dd>{record.passed ? `Passed ×${record.passed}` : `Floor ${record.bestFloor}`}</dd></div>}
    </dl>
    <div className="field-actions">
      <button type="button" className="button primary" onClick={onNew}>{won ? "Start a new run" : "Try again"}</button>
      {onRunItBack && <button type="button" className="button ghost" onClick={onRunItBack}>Run it back on orders</button>}
    </div>
    <details className="field-run-details" onToggle={showDetails}>
      <summary>Run details</summary>
      <p className="field-ending">{endingFor(run)}</p>
      <LadderObjectiveAwards run={run} />
      <RunLines run={run} />
      <OrdersTally run={run} />
      {commendation ? <PayrollReceipt payroll={commendation} startDelay={300} /> : run.commended && career.status === "career" && <p className="field-pay-note">This run's commendation is filed.</p>}
      <ReferencesNote best={best} compact={compact} />
      <details className="field-run-map" open={mapOpen} onToggle={(event) => setMapOpen(event.currentTarget.open)}>
        <summary>Show the map</summary>
        {mapOpen && <FloorMap run={run} compact={compact} />}
      </details>
      <ModeButton route={{ page: "personnel" }} className="button ghost field-run-details__personnel">Personnel Files</ModeButton>
    </details>
  </div>;
}
