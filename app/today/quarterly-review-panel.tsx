// The Quarterly Review page (#review): this week's Regional Manager, your best damage, the week's milestones, today's
// attempts and the button that starts one. An attempt is a coached auto-battle (owner decision 185): it plays in the
// bout reel, stopping every few rounds for your call (app/today/quarterly-coaching.ts), and is filed once the reel has
// shown its end. Take over (plan §2.4) plays on from the beat on screen on the #play mat: the week's score then counts
// as played by hand, coaching ends at the cut, and the mat files it through QuarterlyVerdict. While content
// `raidRevision` is 2 the page is the weekly raid instead (app/today/quarterly-raid-panel.tsx, loaded only then).
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import cardsJson from "../data/cards.json";
import { artistUrl, facingProps, fighterIllustrationUrl, type ArtCard } from "../cards/card-art";
import { BoutReelDialog } from "../mat/bout-reel-dialog";
import type { ReelBeat } from "../mat/bout-reel";
import { matchReceipt } from "../career/career-match";
import { COACHING, PLANS, coach, currentPlan, planById, playStretch, reviewDamage, reviewDone, startReview, takeOverReview, type CoachedReview } from "./quarterly-coaching";
import { careerStore, economy, type Payroll } from "../career/career";
import { launch } from "../play/launch";
import { PayrollReceipt } from "../career/career-payroll";
import { readCollection } from "../collection/collection";
import { fighterShortName } from "../play/fighter-roster";
import { matchTable, useMatchEdition } from "../result/match-edition";
import { editionOf } from "../play/editions";
import type { TableOptions } from "../mat/engine-session";
import { NEEDS_THE_PLAYER } from "../play/launch-queue";
import { attemptsLeft, fileDamage, raidActive, readReview, REVIEW, reviewCardName, reviewFor, reviewSetup, spendAttempt, weekKey } from "./quarterly-review";
import { navigate } from "../shell/routing";
import "./quarterly-review.css";
import { FoldPay, LeadOn } from "../result/result-primary";
import { VerdictPanel } from "../ui/verdict-panel";

type Card = { catalogId: string; name: string; cardType: string };
const CARDS = (cardsJson as unknown as { cards: Card[] }).cards;
const BY_ID = new Map(CARDS.map((card) => [card.catalogId, card]));
const portrait = (id: string) => { const card = BY_ID.get(id); return card ? fighterIllustrationUrl(card) ?? artistUrl(card) : undefined; };
const shortName = fighterShortName;
const cardName = (id: string) => BY_ID.get(id)?.name ?? "a card";
const MILESTONES = economy.packs.earnRules.weeklyBoss?.milestones ?? [];
const paidMilestone = (week: string, damage: number) => Boolean(careerStore.get().state?.receipts.some((entry) => entry.matchId === `weekly:${week}:${damage}`));
// The review is dealt in the printing the edition policy names for it (content/edition-policy.json): the same table for
// everyone. Its Equipment is drawn from the printing the table deals (app/today/quarterly-review.ts).
const REVIEW_TABLE: TableOptions = { tempo: true, locations: false, balancedMarket: true, houseRules: [] };
const TABLE = () => matchTable("weekly", REVIEW_TABLE);
/** The weekly raid's page, downloaded only while the raid is on (docs/quarterly-review-v2.md). */
const QuarterlyRaid = lazy(() => import("./quarterly-raid-panel").then((module) => ({ default: module.QuarterlyRaid })));

export function Milestones({ week, best }: { week: string; best: number }) {
  const top = MILESTONES.at(-1)?.damage ?? 1;
  return <ol className="qr-milestones" aria-label="This week's damage milestones">
    <i className="qr-milestones-fill" style={{ width: `${Math.min(100, (best / top) * 100)}%` }} aria-hidden="true" />
    {MILESTONES.map((milestone) => {
      const reached = best >= milestone.damage || paidMilestone(week, milestone.damage);
      const reward = [milestone.merit ? `${milestone.merit} Merit` : "", milestone["booster-ticket"] ? "a Booster Ticket" : "", milestone["ticket-stub"] ? "a Ticket Stub" : ""].filter(Boolean).join(" + ");
      return <li key={milestone.damage} className={reached ? "is-reached" : ""} style={{ left: `${(milestone.damage / top) * 100}%` }}>
        <b>{milestone.damage}</b><span className="sr-only">{` damage: ${reward}${reached ? ", reached" : ""}`}</span>
      </li>;
    })}
  </ol>;
}

export function QuarterlyReview() {
  if (!raidActive()) return <ManagerReview />;
  return <Suspense fallback={<section className="qr-panel" aria-busy="true"><p className="qr-facts">Opening the review…</p></section>}><QuarterlyRaid /></Suspense>;
}

/** The classic review: this week's Regional Manager. */
function ManagerReview() {
  const week = weekKey();
  const edition = useMatchEdition("weekly");
  const review = reviewFor(week, edition);
  const [record, setRecord] = useState(() => readReview(week));
  const owns = useMemo(() => readCollection("career", careerStore.get()).owns, []);
  const roster = CARDS.filter((card) => card.cardType === "Character" && owns(card.catalogId));
  const [fighterId, setFighterId] = useState(() => record.bestFighter && roster.some((card) => card.catalogId === record.bestFighter) ? record.bestFighter : roster[0]?.catalogId ?? "");
  const left = attemptsLeft(record);
  const setup = fighterId ? reviewSetup(week, fighterId, edition) : null;
  const { attempt, report, start, call, close, takeOver } = useReviewAttempt(week, setup, () => setRecord(readReview(week)));
  const boss = setup?.opponentId ?? review.bossId;
  const bossArt = portrait(boss);
  return <section className="qr-panel" aria-labelledby="qr-title">
    <header className="qr-header">
      <span className="eyebrow">Weekly boss · New Manager every Monday</span>
      <h1 id="review-title">{REVIEW.title}</h1>
    </header>
    <div className="qr-manager">
      <span className="eyebrow">{REVIEW.bossTitle} · {week.replace("-W", ", week ")}</span>
      <h2 id="qr-title">{shortName(boss)}</h2>
      <p className="qr-facts">{REVIEW.bossHp} HP · {REVIEW.difficulty} difficulty</p>
      <p className="qr-attempts">{left ? `${left} ${left === 1 ? "attempt" : "attempts"} left today` : "No attempts left today"}</p>
    </div>
    {bossArt && <div className="qr-boss" aria-hidden="true"><img src={bossArt} alt="" decoding="async" {...facingProps(bossArt)} /></div>}
    <div className="qr-body">
      <div className="qr-actions">
        <label className="qr-fighter"><span>Your fighter</span>
          <select value={fighterId} onChange={(event) => setFighterId(event.target.value)}>{roster.map((card) => <option key={card.catalogId} value={card.catalogId}>{card.name}</option>)}</select>
        </label>
        <p className="qr-rules">Coach every {COACHING.every} rounds · score = damage</p>
        <button type="button" className="button primary" onClick={start} disabled={!left || !setup}>{left ? "Start the review" : "Back tomorrow"} <span aria-hidden="true">→</span></button>
      </div>
      {report && <ReviewReport report={report} />}
      <div className="qr-scorecard">
        <h3>This week's damage</h3>
        <dl className="qr-stats">
          <div><dt>Your best</dt><dd>{record.best}{record.bestFighter ? <small> with {shortName(record.bestFighter)}</small> : null}</dd></div>
          {record.lastWeek && <div><dt>Last week</dt><dd>{record.lastWeek.best}</dd></div>}
        </dl>
        <Milestones week={week} best={record.best} />
      </div>
      <details className="qr-details">
        <summary>Review briefing</summary>
        <p className="qr-briefing">{review.briefing}</p>
        <p>The Manager carries {reviewCardName(review.equipment) ?? "something heavy"}. Your agent fights on its own, and you call the plan every {COACHING.every} rounds, or take over and fight the rest yourself. Your score is the damage you deal before you go down. Milestones pay once a week.</p>
      </details>
    </div>
    {attempt && <BoutReelDialog beats={attempt.beats} start={attempt.start} place={REVIEW.title} cardName={cardName} onClose={close}
      fighters={[{ card: BY_ID.get(attempt.fighterId) as unknown as ArtCard, name: shortName(attempt.fighterId), maxHp: attempt.maxHp[0] }, { card: BY_ID.get(attempt.bossId) as unknown as ArtCard, name: shortName(attempt.bossId), maxHp: attempt.maxHp[1] }]}
      stamp={reviewDone(attempt.review) ? `${reviewDamage(attempt.review)} dmg` : undefined}
      onTakeOver={(eventIndex) => takeOver(eventIndex)}
      between={<CoachCall review={attempt.review} beats={attempt.beats} names={[shortName(attempt.fighterId), shortName(attempt.bossId)]} onCall={call} onTakeOver={() => takeOver(null)} />} />}
  </section>;
}

/** One coached attempt at a time: start it, play it stretch by stretch, file it when the reel ends, or hand it to the mat. */
function useReviewAttempt(week: string, setup: ReviewSetup | null, refresh: () => void) {
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [report, setReport] = useState<Report | null>(null);
  const start = () => {
    if (!setup) return;
    const spent = spendAttempt(week);
    refresh();
    if (!spent) return;
    setReport(null);
    // The Equipment comes from the printing this table deals, whatever the page showed a render ago.
    const table = TABLE();
    const dealt = reviewSetup(week, setup.fighterId, editionOf({ mode: "quick-duel", table }));
    const coached = startReview({ mode: "quick-duel", seed: dealt.seed, fighters: [dealt.fighterId, dealt.opponentId], table, difficulty: dealt.difficulty, event: dealt.event, position: dealt.position });
    const game = coached.session.game as unknown as { players: { hp: number; maxHp: number }[] };
    const opening: Attempt = { review: coached, fighterId: setup.fighterId, bossId: setup.opponentId, beats: [], start: [game.players[0].hp, game.players[1].hp], maxHp: [game.players[0].maxHp, game.players[1].maxHp], resultId: `${week}:${Date.now()}` };
    setAttempt(play(opening));
  };
  /** Play the next stretch and add its beats, each numbered by the game's own event index (Take over cuts by it). */
  const play = (current: Attempt): Attempt => {
    const from = current.review.shown;
    const stretch = playStretch(current.review);
    const beats = stretch.beats.map((beat) => ("at" in beat ? { ...beat, at: beat.at + from } : beat));
    return { ...current, beats: [...current.beats, ...beats] };
  };
  const call = (planId: string) => { if (!attempt) return; coach(attempt.review, planId); setAttempt(play(attempt)); };
  // The attempt is filed once the reel has shown its end (so a take-over in the last stretch is never filed as Auto's),
  // or when the page closes on a finished bout nobody took over.
  const unfiled = useRef<Attempt | null>(null);
  unfiled.current = attempt;
  useEffect(() => () => { const left = unfiled.current; if (left && reviewDone(left.review)) fileAttempt(week, left); }, [week]);
  const close = () => {
    if (attempt && reviewDone(attempt.review)) { setReport(fileAttempt(week, attempt)); refresh(); }
    setAttempt(null);
  };
  /** Take over: the bout continues on the mat from the beat on screen (or the call's pause), hand-played from there. */
  const takeOver = (eventIndex: number | null) => {
    if (!attempt) return;
    const saved = takeOverReview(attempt.review, eventIndex, week);
    unfiled.current = null;
    setAttempt(null);
    launch({ mode: "quick-duel", fighterId: attempt.fighterId, opponentId: attempt.bossId, seed: saved.setup.seed, table: saved.setup.table as TableOptions, difficulty: saved.setup.difficulty ?? REVIEW.difficulty, event: { kind: "weekly", id: week }, restore: saved, auto: NEEDS_THE_PLAYER });
  };
  return { attempt, report, start, call, close, takeOver };
}

/** An attempt in progress: the coached review and every beat played so far. */
type ReviewSetup = ReturnType<typeof reviewSetup>;
type Attempt = { review: CoachedReview; fighterId: string; bossId: string; beats: ReelBeat[]; start: [number, number]; maxHp: [number, number]; resultId: string };
type Report = Filed & { damage: number; rounds: number; calls: string[]; matchPayroll: Payroll | null };

/** File a finished attempt once: the week's damage, its milestones, and the bout through the one reward door. */
const filedAttempts = new Map<string, Report>();
function fileAttempt(week: string, attempt: Attempt): Report {
  const known = filedAttempts.get(attempt.resultId);
  if (known) return known;
  const { review } = attempt;
  const damage = reviewDamage(review);
  const filed = fileResult(week, damage, attempt.fighterId, attempt.resultId);
  const receipt = matchReceipt(review.session, { auto: true });
  const matchPayroll = receipt ? careerStore.fileResult(receipt) : null;
  const report = { ...filed, damage, rounds: (review.session.game as unknown as { round: number }).round, calls: [...review.calls], matchPayroll };
  filedAttempts.set(attempt.resultId, report);
  return report;
}

/** The corner's call at a break: where the bout stands, the three game plans, and Take over. */
function CoachCall({ review, beats, names, onCall, onTakeOver }: { review: CoachedReview; beats: ReelBeat[]; names: [string, string]; onCall: (planId: string) => void; onTakeOver: () => void }) {
  const currentRef = useRef<HTMLButtonElement>(null);
  useEffect(() => { currentRef.current?.focus(); }, []);
  const last = beats.at(-1);
  const hp = last?.hp[0] ?? 0;
  const current = currentPlan(review);
  // The round and both HP values head the call (UX-10): on a short landscape screen the stage above has scrolled away.
  return <div className="qr-call" role="group" aria-labelledby="qr-call-title">
    <dl className="qr-call-score" aria-label="Where the bout stands"><div><dt>Round</dt><dd>{last?.round ?? 1}</dd></div><div><dt>{names[0]}</dt><dd>{hp} HP</dd></div><div><dt>{names[1]}</dt><dd>{last?.hp[1] ?? 0} HP</dd></div></dl>
    <p id="qr-call-title"><b>Your call, coach.</b> {reviewDamage(review)} damage dealt, {hp} HP left. How should your agent fight the next {COACHING.every} rounds?</p>
    <div className="qr-call-plans">{PLANS.map((plan) => <button key={plan.id} type="button" ref={plan.id === current ? currentRef : undefined} className={`qr-plan${plan.id === current ? " is-current" : ""}`} onClick={() => onCall(plan.id)}>
      <b>{plan.name}{plan.id === current ? <small> · current plan</small> : null}</b><span>{plan.call}</span>
    </button>)}</div>
    <p className="qr-call-takeover"><button type="button" className="button ghost" onClick={onTakeOver}>Take over</button> <span>Fight the rest yourself on the mat. Your score then counts as played by hand, and the coaching stops.</span></p>
  </div>;
}

/** Under the panel after an attempt: the score, the week's best, the calls and what it paid. */
function ReviewReport({ report }: { report: Report }) {
  return <section className="qr-verdict" aria-label="Review report">
    <span className="eyebrow">Review filed · {report.rounds} rounds</span>
    <p><b>{report.damage} damage</b> to the {REVIEW.bossTitle}. {report.improved ? (report.previous ? `A new best this week (up from ${report.previous}).` : "Your first score this week.") : `Your best this week is still ${report.best}.`}</p>
    <p className="qr-calls">Your calls: {report.calls.map((id) => planById(id).name).join(" → ")}</p>
    {report.payroll?.eligible ? <PayrollReceipt payroll={report.payroll} startDelay={200} /> : null}
    {report.matchPayroll?.eligible ? <PayrollReceipt payroll={report.matchPayroll} startDelay={400} /> : null}
  </section>;
}

/**
 * Under a finished attempt's result: the damage, the week's best, and any milestones it reached (paid once). A raid
 * attempt also files its mechanics handled (`handled`), a personal best of its own that pays nothing.
 */
export type Filed = { improved: boolean; previous: number; best: number; payroll: Payroll | null; handled?: number; bestHandled?: number; handledImproved?: boolean };
// Filed once per result, even when the result screen renders more than once.
const filedResults = new Map<string, Filed>();
export function fileResult(week: string, damage: number, fighterId: string, resultId: string, handled?: number): Filed {
  const known = filedResults.get(resultId);
  if (known) return known;
  const { record, improved, previous, handledImproved } = fileDamage(week, damage, fighterId, handled);
  const payroll = careerStore.get().status === "career" ? careerStore.recordWeeklyBoss({ week, damage }) : null;
  const filed = { improved, previous, best: record.best, payroll, ...(handled === undefined ? {} : { handled, bestHandled: record.bestHandled ?? handled, handledImproved }) };
  filedResults.set(resultId, filed);
  return filed;
}

/** The score line: the damage, and the week's best. */
export const damageLine = (damage: number, target: string, { improved, previous, best }: Filed) =>
  <p><b>{damage} damage</b> to {target}. {improved ? (previous ? `A new best this week (up from ${previous}).` : "Your first score this week.") : `Your best this week is still ${best}.`}</p>;
/** A raid's second score: the mechanics handled, and the week's best tally (a personal record). */
export const handledLine = ({ handled, bestHandled, handledImproved }: Filed) => handled === undefined ? null
  : <p><b>{handled} {handled === 1 ? "mechanic" : "mechanics"} handled</b> (parts broken and deadlines pushed back). {handledImproved ? "A personal best this week." : `Your best this week is ${bestHandled}.`}</p>;

/** The mat's result for a review fought by hand after Take over. `handled` and `target` are a raid's. */
export function QuarterlyVerdict({ week, damage, fighterId, resultId, handled, target = `the ${REVIEW.bossTitle}` }: { week: string; damage: number; fighterId: string; resultId: string; handled?: number; target?: string }) {
  const filed = fileResult(week, damage, fighterId, resultId, handled);
  const { payroll } = filed;
  return <VerdictPanel label={REVIEW.title} eyebrow={REVIEW.title} onward={<LeadOn label="Back to the review" onPress={() => navigate({ page: "review" })} />}>
    {damageLine(damage, target, filed)}
    {handledLine(filed)}
    <FoldPay id="quarterly-milestone" label="Quarterly Review milestone" payroll={payroll}>{payroll?.eligible ? <PayrollReceipt payroll={payroll} startDelay={200} /> : null}</FoldPay>
  </VerdictPanel>;
}
